import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, realpath, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { type TestContext } from "node:test";
// This test never reads MONGODB_URI and never connects to a shared server.
export async function disposableMongo(t: TestContext) {
  const tempRoot = await realpath(tmpdir());
  const dir = await mkdtemp(join(tempRoot, "krishiora-mongo-"));
  const cleanup = async () => {
    const actual = await realpath(dir);
    assert.equal(dirname(actual), tempRoot);
    assert.equal(actual, dir);
    await rm(actual, { recursive: true, maxRetries: 5 });
  };

  const reservation = createServer().listen(0, "127.0.0.1");
  await once(reservation, "listening");
  const address = reservation.address();
  assert.ok(address && typeof address === "object");
  const port = String(address.port);
  reservation.close();
  await once(reservation, "close");

  const child = spawn(
    "mongod",
    [
      "--dbpath",
      dir,
      "--port",
      port,
      "--bind_ip",
      "127.0.0.1",
      "--wiredTigerCacheSizeGB",
      "0.25",
    ],
    { windowsHide: true, stdio: ["ignore", "pipe", "ignore"] },
  );
  const closed = new Promise<void>((resolve) =>
    child.once("close", () => resolve()),
  );
  const stop = async () => {
    if (child.pid && child.exitCode === null && !child.killed) child.kill();
    await closed;
  };
  t.after(async () => {
    await stop();
    await cleanup();
  });
  const listening = await new Promise<boolean>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error("Disposable mongod startup timed out")),
      30000,
    );
    timer.unref();
    child.once("error", (error: NodeJS.ErrnoException) => {
      clearTimeout(timer);
      if (error.code === "ENOENT") resolve(false);
      else reject(error);
    });
    child.once("exit", (code) => {
      clearTimeout(timer);
      reject(new Error("Disposable mongod exited before listening: " + code));
    });
    let output = "";
    child.stdout.on("data", (chunk) => {
      output = (output + chunk.toString()).slice(-32768);
      if (output.includes("Waiting for connections")) {
        clearTimeout(timer);
        resolve(true);
      }
    });
  });
  if (!listening) {
    t.skip("Install mongod on PATH for the isolated real-database test");
    return;
  }
  return { uri: `mongodb://127.0.0.1:${port}/krishiora_test`, stop };
}
