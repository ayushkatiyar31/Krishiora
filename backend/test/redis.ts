import { RedisMemoryServer } from "redis-memory-server";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import type { TestContext } from "node:test";
import { Redis } from "ioredis";

export async function disposableRedis(t: TestContext, minimumVersion = "3.0") {
  const downloadDir = process.env.REDISMS_DOWNLOAD_DIR ?? resolve(dirname(fileURLToPath(import.meta.url)), "../../.local-checks/redis-memory-server");
  const server = new RedisMemoryServer({ binary: { downloadDir } });
  let probe: Redis | undefined;
  try {
    const host = await server.getHost();
    const port = await server.getPort();
    probe = new Redis({ host, port, connectTimeout: 3000, maxRetriesPerRequest: 1, retryStrategy: () => null });
    probe.on("error", () => undefined);
    const info = await probe.info("server");
    const version = /^redis_version:(\d+)\.(\d+)\./m.exec(info);
    const [requiredMajor, requiredMinor] = minimumVersion.split(".").map(Number);
    const belowMinimum = !version || Number(version[1]) < requiredMajor! || (Number(version[1]) === requiredMajor && Number(version[2]) < requiredMinor!);
    if (belowMinimum) {
      await probe.quit();
      probe = undefined;
      await server.stop();
      t.skip(`Redis ${minimumVersion}+ required for this integration test`);
      return undefined;
    }
    const url = `redis://${host}:${port}`;
    await probe.quit();
    probe = undefined;
    t.after(async () => { await server.stop(); });
    return url;
  } catch (error) {
    probe?.disconnect();
    await server.stop().catch(() => undefined);
    throw error;
  }
}
