// Explicit opt-in: fixed public test location only, no account credentials or GPS.
import assert from "node:assert/strict";
if (process.env.VERIFY_LIVE_MAPS !== "1") throw Error("Set VERIFY_LIVE_MAPS=1 to contact approved map providers");
const headers = { "User-Agent": "KrishioraMapVerification/1.0", Referer: "http://localhost:3210/en/farmer/shops" };
for (const [provider, url] of [
  ["OpenStreetMap", "https://tile.openstreetmap.org/0/0/0.png"],
  ["Photon", "https://photon.komoot.io/api/?q=Hisar&limit=1"],
]) {
  const started = performance.now();
  const response = await fetch(url, { headers, credentials: "omit", signal: AbortSignal.timeout(15000) });
  assert.equal(response.status, 200, provider);
  if (provider === "Photon") assert.ok(Array.isArray((await response.json()).features));
  else { assert.match(response.headers.get("content-type") ?? "", /image\/png/); assert.ok((await response.arrayBuffer()).byteLength > 0); }
  console.log(`${provider} status=200 elapsedMs=${Math.round(performance.now() - started)}`);
}
