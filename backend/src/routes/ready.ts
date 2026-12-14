import type { RequestHandler } from "express";

export function readiness(check: () => Promise<boolean>): RequestHandler {
  return async (_req, res) => {
    let ready = false;
    try {
      ready = await check();
    } catch {
      // A failed probe must not disclose driver or topology information.
    }
    res.set("Cache-Control", "no-store");
    res
      .status(ready ? 200 : 503)
      .json({ status: ready ? "ready" : "unavailable" });
  };
}
