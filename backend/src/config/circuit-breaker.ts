import { Redis } from "ioredis";
type RedisClient = InstanceType<typeof Redis>;

const claimScript = `local untilAt=tonumber(redis.call('hget',KEYS[1],'untilAt') or '0'); if untilAt > tonumber(ARGV[1]) then return 0 end; local failures=tonumber(redis.call('hget',KEYS[1],'failures') or '0'); if failures >= tonumber(ARGV[2]) then if redis.call('set',KEYS[2],'1','NX','PX',ARGV[3]) then return 1 else return 0 end end; return 1`;
const failScript = `redis.call('del',KEYS[2]); local n=redis.call('hincrby',KEYS[1],'failures',1); if n >= tonumber(ARGV[1]) then redis.call('hset',KEYS[1],'untilAt',tonumber(ARGV[2])+tonumber(ARGV[3])) end; redis.call('pexpire',KEYS[1],tonumber(ARGV[3])*4); return n`;

/** A Redis-coordinated breaker shared by API replicas. Error contents never enter Redis. */
export class RedisCircuitBreakers {
  private readonly redis: RedisClient;
  private readonly threshold: number;
  private readonly cooldownMs: number;
  constructor(redis: RedisClient, threshold = 5, cooldownMs = 5_000) { this.redis = redis; this.threshold = threshold; this.cooldownMs = cooldownMs; }
  async run<T>(name: "weather" | "market", operation: () => Promise<T>): Promise<T> {
    const key = `krishiora:breaker:${name}`;
    const allowed = await this.redis.eval(claimScript, 2, key, `${key}:probe`, Date.now(), this.threshold, this.cooldownMs * 2);
    if (Number(allowed) !== 1) throw new Error("PROVIDER_CIRCUIT_OPEN");
    try {
      const result = await operation();
      await this.redis.del(key);
      return result;
    } catch (error) {
      await this.redis.eval(failScript, 2, key, `${key}:probe`, this.threshold, Date.now(), this.cooldownMs);
      throw error;
    }
  }
  async status(name: "weather" | "market") {
    const values = await this.redis.hgetall(`krishiora:breaker:${name}`);
    const openUntil = Number(values.untilAt ?? 0);
    return { state: openUntil > Date.now() ? "open" as const : "closed" as const, retryAfterMs: Math.max(0, openUntil - Date.now()) };
  }
}
