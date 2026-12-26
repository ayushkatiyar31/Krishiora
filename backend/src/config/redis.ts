import { Redis } from "ioredis";
type RedisClient = InstanceType<typeof Redis>;
import { randomUUID } from "node:crypto";
import { Queue, Worker, type JobsOptions } from "bullmq";
type RedisQueue = Queue;
type RedisWorker = Worker;

export type RedisConfig = { url: string; production: boolean };
export function readRedisConfig(env: NodeJS.ProcessEnv): RedisConfig {
  const url = env.REDIS_URL;
  if (!url || !URL.canParse(url) || !["redis:", "rediss:"].includes(new URL(url).protocol))
    throw new Error("Set REDIS_URL to a redis:// or rediss:// URL.");
  if (env.NODE_ENV === "production" && new URL(url).protocol !== "rediss:")
    throw new Error("Production REDIS_URL must use TLS (rediss://).");
  return { url, production: env.NODE_ENV === "production" };
}

export const cacheKeys = {
  weather: (key: string) => `krishiora:weather:${key}`,
  geocode: (key: string) => `krishiora:geocode:${key}`,
  market: (key: string) => `krishiora:market:${key}`,
  alerts: (key: string) => `krishiora:alerts:${key}`,
};

export class RedisJsonCache {
  private readonly redis: RedisClient;
  constructor(redis: RedisClient) { this.redis = redis; }
  async get<T>(key: string): Promise<T | undefined> {
    const value = await this.redis.get(key);
    if (value === null) return undefined;
    try { return JSON.parse(value) as T; } catch { await this.redis.del(key); return undefined; }
  }
  async set<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
    await this.redis.set(key, JSON.stringify(value), "EX", ttlSeconds);
  }
  async getOrLoad<T>(key: string, ttlSeconds: number, load: () => Promise<T>): Promise<T> {
    const cached = await this.get<T>(key);
    if (cached !== undefined) return cached;
    const lock = `${key}:lock`;
    const owner = randomUUID();
    if (await this.redis.set(lock, owner, "PX", 15000, "NX") === "OK") {
      try {
        const secondRead = await this.get<T>(key);
        if (secondRead !== undefined) return secondRead;
        const value = await load();
        await this.set(key, value, ttlSeconds);
        return value;
      } finally {
        await this.redis.eval("if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end", 1, lock, owner);
      }
    }
    for (let attempt = 0; attempt < 30; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      const value = await this.get<T>(key);
      if (value !== undefined) return value;
      if (await this.redis.exists(lock) === 0) return this.getOrLoad(key, ttlSeconds, load);
    }
    throw new Error("SHARED_CACHE_LOAD_TIMEOUT");
  }
  async ping() { return (await this.redis.ping()) === "PONG"; }
}

export type JobName = "market.refresh" | "alerts.refresh" | "twin.sync";
export type JobPayloads = { "market.refresh": { query: Record<string, string | undefined> }; "alerts.refresh": { ownerId: string }; "twin.sync": { ownerId: string; farmId: string; version: number } };
export type JobScheduler = { schedule<N extends JobName>(name: N, payload: JobPayloads[N], dedupeKey: string, delayMs?: number): Promise<void> };
export const JOB_QUEUE = "krishiora-background";
const defaultJobOptions: JobsOptions = { attempts: 4, backoff: { type: "exponential", delay: 1000 }, removeOnComplete: { age: 3600, count: 1000 }, removeOnFail: { age: 86400, count: 5000 } };

export function createRedisRuntime(config: RedisConfig) {
  const redis = new Redis(config.url, { maxRetriesPerRequest: null, enableReadyCheck: true, connectTimeout: 5000, retryStrategy: (attempt: number) => Math.min(attempt * 250, 5000) });
  redis.on("error", () => console.error("Redis connection error"));
  const cache = new RedisJsonCache(redis);
  let queue: RedisQueue | undefined;
  let worker: RedisWorker | undefined;
  let monitor: NodeJS.Timeout | undefined;
  let stopping = false;
  async function initialize() {
    await redis.ping();
    const info = await redis.info("server");
    const version = /^redis_version:(\d+)\.(\d+)/m.exec(info);
    if (!version || Number(version[1]) < 5) throw new Error("REDIS_VERSION_UNSUPPORTED");
    queue ??= new Queue(JOB_QUEUE, { connection: redis, defaultJobOptions });
    queue.on("error", () => console.error("Background queue error"));
    await queue.waitUntilReady();
    monitor ??= setInterval(() => {
      void (async () => {
        const counts = await queue?.getJobCounts("waiting", "active", "completed", "failed", "delayed");
        if (counts) console.info("Background queue metrics", JSON.stringify(counts));
      })().catch(() => console.warn("Background queue metrics unavailable"));
    }, 60_000);
    monitor.unref();
  }
  return {
    redis, cache,
    scheduler: {
      async schedule<N extends JobName>(name: N, payload: JobPayloads[N], dedupeKey: string, delayMs = 0) {
        if (stopping) return;
        if (!queue) await initialize();
        await queue!.add(name, payload, { jobId: dedupeKey, ...(delayMs ? { delay: delayMs } : {}), ...defaultJobOptions });
      },
    } satisfies JobScheduler,
    initialize,
    async scheduleMarketIngestion() {
      if (!queue) await initialize();
      await queue!.upsertJobScheduler("market-hourly-recorded-prices", { every: 3600000 }, {
        name: "market.refresh", data: { query: {} }, opts: defaultJobOptions,
      });
    },
    async startWorker(processors: { [N in Exclude<JobName, "twin.sync">]: (payload: JobPayloads[N]) => Promise<void> } & { "twin.sync"?: (payload: JobPayloads["twin.sync"]) => Promise<void> }) {
      if (!queue) await initialize();
      worker ??= new Worker(JOB_QUEUE, async (job) => {
        const handler = processors[job.name as JobName] as (payload: unknown) => Promise<void> | undefined;
        if (!handler) throw new Error("UNSUPPORTED_BACKGROUND_JOB");
        await handler(job.data);
      }, { connection: redis, concurrency: 4, limiter: { max: 20, duration: 1000 }, lockDuration: 120_000, maxStalledCount: 1 });
      worker.on("failed", (job) => console.error("Background job failed", job?.name ?? "unknown", job?.attemptsMade ?? 0));
      worker.on("error", () => console.error("Background worker error"));
    },
    async healthy() {
      try {
        const probe = (async () => {
          if ((await redis.ping()) !== "PONG") return false;
          const info = await redis.info("server");
          const version = /^redis_version:(\d+)\.(\d+)/m.exec(info);
          if (!version || Number(version[1]) < 5 || !queue) return false;
          const counts = await queue.getJobCounts("waiting", "active", "failed", "delayed");
          return Object.values(counts).every(Number.isFinite);
        })();
        let timer: NodeJS.Timeout | undefined;
        try {
          return await Promise.race([probe, new Promise<false>((resolve) => { timer = setTimeout(() => resolve(false), 2000); timer.unref(); })]);
        } finally { clearTimeout(timer); }
      } catch { return false; }
    },
    async metrics() {
      try { return queue ? await queue.getJobCounts("waiting", "active", "completed", "failed", "delayed") : undefined; }
      catch { return undefined; }
    },
    async close() {
      stopping = true;
      if (monitor) clearInterval(monitor);
      if (worker) {
        let timer: NodeJS.Timeout | undefined;
        await Promise.race([
          worker.close(),
          new Promise<void>((resolve) => {
            timer = setTimeout(() => { void worker?.close(true).finally(resolve); }, 10_000);
            timer.unref();
          }),
        ]);
        clearTimeout(timer);
      }
      await queue?.close().catch(() => undefined);
      if (redis.status === "ready") {
        let timer: NodeJS.Timeout | undefined;
        await Promise.race([
          redis.quit().then(() => undefined).catch(() => redis.disconnect()),
          new Promise<void>((resolve) => { timer = setTimeout(() => { redis.disconnect(); resolve(); }, 1500); timer.unref(); }),
        ]);
        clearTimeout(timer);
      } else redis.disconnect();
    },
  };
}

export type RedisRuntime = ReturnType<typeof createRedisRuntime>;
