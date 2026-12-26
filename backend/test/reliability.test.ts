import assert from "node:assert/strict";
import test from "node:test";
import { createRedisRuntime, readRedisConfig, RedisJsonCache } from "../src/config/redis.ts";
import { RedisCircuitBreakers } from "../src/config/circuit-breaker.ts";
import { disposableRedis } from "./redis.ts";
import { Redis } from "ioredis";
import { Queue } from "bullmq";
import { refreshMarketPrices } from "../src/modules/markets/market.service.ts";

test("Redis configuration requires an explicit URL and TLS in production", () => {
  assert.throws(() => readRedisConfig({ NODE_ENV: "test" }));
  assert.throws(() => readRedisConfig({ NODE_ENV: "production", REDIS_URL: "redis://cache.internal:6379" }));
  assert.equal(readRedisConfig({ NODE_ENV: "test", REDIS_URL: "redis://127.0.0.1:6379" }).production, false);
});

test("Redis shares cache loads, expires keys and coordinates circuit breakers across clients", { timeout: 20000 }, async (t) => {
  const url = await disposableRedis(t, "6.2");
  if (!url) return;
  const redisA = new Redis(url, { maxRetriesPerRequest: 1, retryStrategy: () => null });
  const redisB = new Redis(url, { maxRetriesPerRequest: 1, retryStrategy: () => null });
  redisA.on("error", () => undefined);
  redisB.on("error", () => undefined);
  const cacheA = new RedisJsonCache(redisA);
  const cacheB = new RedisJsonCache(redisB);
  t.after(() => { redisA.disconnect(); redisB.disconnect(); });
  let loads = 0;
  const values = await Promise.all(Array.from({ length: 12 }, (_, index) => (index % 2 ? cacheA : cacheB).getOrLoad("test:shared", 30, async () => {
    loads++;
    await new Promise((resolve) => setTimeout(resolve, 40));
    return { result: "shared" };
  })));
  assert.equal(loads, 1);
  assert.ok(values.every((value) => value.result === "shared"));
  await cacheA.set("test:expires", { value: 1 }, 1);
  await new Promise((resolve) => setTimeout(resolve, 1100));
  assert.equal(await cacheB.get("test:expires"), undefined);

  const breaker = new RedisCircuitBreakers(redisA, 2, 100);
  const breakerOtherInstance = new RedisCircuitBreakers(redisB, 2, 100);
  await assert.rejects(breaker.run("market", async () => { throw new Error("provider failure"); }));
  await assert.rejects(breakerOtherInstance.run("market", async () => { throw new Error("provider failure"); }));
  await assert.rejects(breakerOtherInstance.run("market", async () => "must not run"), /PROVIDER_CIRCUIT_OPEN/);
  assert.equal((await breakerOtherInstance.status("market")).state, "open");
  await new Promise((resolve) => setTimeout(resolve, 110));
  let releaseProbe!: () => void;
  const probe = breaker.run("market", async () => new Promise<string>((resolve) => { releaseProbe = () => resolve("recovered"); }));
  await new Promise((resolve) => setTimeout(resolve, 5));
  await assert.rejects(breakerOtherInstance.run("market", async () => "parallel probe must not run"), /PROVIDER_CIRCUIT_OPEN/);
  releaseProbe();
  assert.equal(await probe, "recovered");
  assert.equal((await breaker.status("market")).state, "closed");
});

test("BullMQ retries provider failures, deduplicates jobs, limits concurrency and shuts down cleanly", { timeout: 45000 }, async (t) => {
  const url = await disposableRedis(t, "6.2");
  if (!url) return;
  const runtime = createRedisRuntime({ url, production: false });
  let closed = false;
  t.after(async () => { if (!closed) await runtime.close(); });
  await runtime.initialize();
  assert.equal(await runtime.healthy(), true);
  let providerAttempts = 0;
  let active = 0;
  let peak = 0;
  let concurrencyCompleted = 0;
  let delayedCompleted = false;
  const breakers = new RedisCircuitBreakers(runtime.redis);
  const provider = {
    name: "test provider",
    async fetch() {
      providerAttempts++;
      if (providerAttempts < 3) throw new Error("temporary provider outage");
      return { records: [], retrievedAt: new Date().toISOString() };
    },
  };
  await runtime.startWorker({
    "market.refresh": async ({ query }) => { await refreshMarketPrices(provider, query, runtime.cache, breakers); },
    "alerts.refresh": async ({ ownerId }) => {
      if (ownerId === "delayed-owner") delayedCompleted = true;
      active++;
      peak = Math.max(peak, active);
      await new Promise((resolve) => setTimeout(resolve, 50));
      active--;
      concurrencyCompleted++;
    },
  });
  await runtime.scheduler.schedule("market.refresh", { query: { state: "Test" } }, "test-market-job");
  await runtime.scheduler.schedule("market.refresh", { query: { state: "Test" } }, "test-market-job");
  for (let index = 0; index < 120 && providerAttempts < 3; index++) await new Promise((resolve) => setTimeout(resolve, 100));
  assert.equal(providerAttempts, 3, "deduplicated market job retries provider failures and recovers");
  await runtime.scheduler.schedule("alerts.refresh", { ownerId: "delayed-owner" }, "test-alert-delayed", 250);
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal(delayedCompleted, false, "delayed job must not start early");
  for (let index = 0; index < 6; index++) await runtime.scheduler.schedule("alerts.refresh", { ownerId: `test-owner-${index}` }, `test-alert-${index}`);
  for (let index = 0; index < 100 && concurrencyCompleted < 7; index++) await new Promise((resolve) => setTimeout(resolve, 100));
  assert.equal(concurrencyCompleted, 7);
  assert.ok(peak > 1 && peak <= 4, "worker concurrency should be parallel and capped at four");
  const counts = await runtime.metrics();
  assert.ok(counts && (counts.completed ?? 0) >= 7);
  const started = Date.now();
  await runtime.scheduleMarketIngestion();
  await runtime.scheduleMarketIngestion();
  const queue = new Queue("krishiora-background", { connection: { url } });
  try {
    const schedules = await queue.getJobSchedulers();
    assert.equal(schedules.filter(s => s.key === "market-hourly-recorded-prices").length, 1);
  } finally { await queue.close(); }
  await runtime.close();
  closed = true;
  assert.ok(Date.now() - started < 5000, "idle worker and Redis should shut down gracefully");
});
