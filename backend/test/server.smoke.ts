import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import sharp from "sharp";
import { UserModel } from "../src/modules/users/user.model.ts";
import { once } from "node:events";
import { createServer } from "node:net";
import { test } from "node:test";
import { setTimeout as wait } from "node:timers/promises";
import { connectDatabase, disconnectDatabase } from "../src/config/database.ts";
import { readAuthConfig } from "../src/config/auth.ts";
import { login } from "../src/modules/auth/session.service.ts";
import { disposableMongo } from "./mongo.ts";
import { disposableRedis } from "./redis.ts";

test(
  "compiled server process restores a disposable session and quotas across restart",
  { timeout: 90000 },
  async (t) => {
    const db = await disposableMongo(t, true);
    if (!db) return;
    const redisUrl = await disposableRedis(t, "6.2");
    if (!redisUrl) return;
    const origin = "https://example.invalid";
    const env = {
      NODE_ENV: "test",
      MONGODB_URI: db.uri,
      REDIS_URL: redisUrl,
      FRONTEND_ORIGIN: origin,
      JWT_ACCESS_SECRET: randomBytes(32).toString("hex"),
      OTP_HMAC_SECRET: randomBytes(32).toString("hex"),
      SMS_PROVIDER: "disabled",
      TTS_PROVIDER: "disabled",
      TTS_STORAGE_KEY: "",
      OTP_REQUESTS_PER_IP_HOUR: "1",
      TRUSTED_PROXY_IPS: "",
      CROP_HEALTH_STORAGE_KEY: randomBytes(32).toString("hex"),
      CROP_HEALTH_PROVIDER: "disabled",
      CROP_HEALTH_LIVE_ANALYSIS_ENABLED: "false",
    };
    // Prepare the session only in the disposable database, without adding a route.
    await connectDatabase(db.uri);
    t.after(disconnectDatabase);
    const tokens = await login(readAuthConfig(env), {
      phoneNumber: "+919876543210",
      preferredLanguage: "hi",
    });
    await UserModel.create({ phoneNumber: "+919876543211", roles: ["FARMER"], accountStatus: "ACTIVE", phoneVerifiedAt: new Date(), onboardingCompleted: true });
    const farmerTokens = await login(readAuthConfig(env), { phoneNumber: "+919876543211", preferredLanguage: "hi" });
    const image = (await sharp({ create: { width: 96, height: 96, channels: 3, background: "green" } }).jpeg().withMetadata({ orientation: 6 }).toBuffer()).toString("base64");
    const upload = { requestId: randomUUID(), image: "data:image/jpeg;base64," + image, language: "hi", cropDetails: { cropName: "गेहूँ" }, storageConsent: true, consentVersion: "crop-health-privacy-1" };
    let imageId: string | undefined;
    await disconnectDatabase();
    for (const expected of [503, 429]) {
      const reservation = createServer().listen(0, "127.0.0.1");
      await once(reservation, "listening");
      const address = reservation.address();
      assert.ok(address && typeof address === "object");
      reservation.close();
      await once(reservation, "close");
      const base = "http://127.0.0.1:" + address.port + "/api/v1/";
      const child = spawn(process.execPath, ["dist/server.js"], {
        windowsHide: true,
        stdio: ["ignore", "pipe", "pipe"],
        env: { ...process.env, ...env, PORT: String(address.port) },
      });
      const closed = once(child, "close");
      let output = "";
      for (const stream of [child.stdout, child.stderr])
        stream.on("data", (data) => {
          output += data.toString();
        });
      try {
        for (
          let i = 0;
          i < 150 &&
          !output.includes("API listening") &&
          child.exitCode === null;
          i++
        )
          await wait(100);
        assert.ok(output.includes("API listening"));
        for (const path of ["health", "ready"])
          assert.equal((await fetch(base + path)).status, 200);
        const identity = await fetch(base + "auth/me", {
          headers: { cookie: "kr_access=" + tokens.access },
        });
        assert.equal(identity.status, 200);
        assert.equal((await identity.json()).accountStatus, "PENDING");
        assert.equal((await fetch(base + "crop-health/capabilities")).status, 401);
        assert.equal((await fetch(base + "crop-health/capabilities", { headers: { cookie: "kr_access=" + tokens.access } })).status, 403);
        const farmerHeaders = { cookie: "kr_access=" + farmerTokens.access, origin, "x-krishiora-csrf": "1", "content-type": "application/json" };
        const speech = await fetch(base + "speech/capabilities", { headers: farmerHeaders }); assert.equal(speech.status, 200); const speechCaps = await speech.json(); assert.equal(speechCaps.available, false); assert.equal(speechCaps.requiresConfirmation, true); assert.equal(speechCaps.liveProviderConfigured, false);
        const disabledSpeech = await fetch(base + "speech/transcriptions", { method: "POST", headers: farmerHeaders, body: "{}" }); assert.equal(disabledSpeech.status, 503); assert.equal((await disabledSpeech.json()).code, "SPEECH_UNAVAILABLE");
        const tts = await fetch(base + "tts/capabilities", { headers: farmerHeaders }); assert.equal(tts.status, 200); const ttsCaps = await tts.json(); assert.equal(ttsCaps.available, false); assert.equal(ttsCaps.unvalidatedResponsesAllowed, false); assert.deepEqual(ttsCaps.eligibleVerification, ["PLATFORM_POLICY"]);
        const caps = await fetch(base + "crop-health/capabilities", { headers: farmerHeaders }); assert.equal(caps.status, 200); const capability = await caps.json(); assert.equal(capability.uploadAvailable, true); assert.equal(capability.analysisAvailable, false); assert.equal(capability.assessmentAvailable, false); assert.equal(capability.guidanceAvailable, false); assert.equal(capability.guidanceConsentVersion, "crop-health-guidance-1"); assert.equal(capability.maxImagesPerAssessment, 3); assert.equal(capability.contextConsentVersion, "crop-health-context-1"); assert.equal(capability.liveAnalysisValidated, false);
        const stored = await fetch(base + "crop-health/images", { method: "POST", headers: farmerHeaders, body: JSON.stringify(upload) }); assert.equal(stored.status, expected === 503 ? 201 : 200); const storedImage = await stored.json(); if (imageId) assert.equal(storedImage.id, imageId); imageId = storedImage.id; assert.equal(storedImage.cropDetails.cropName, "गेहूँ");
        const privateImage = await fetch(base + `crop-health/images/${imageId}/image`, { headers: { cookie: farmerHeaders.cookie } }); assert.equal(privateImage.status, 200); assert.equal((await sharp(Buffer.from(await privateImage.arrayBuffer())).metadata()).exif, undefined);
        const blocked = await fetch(base + `crop-health/images/${imageId}/analyze`, { method: "POST", headers: farmerHeaders, body: JSON.stringify({ requestId: randomUUID(), processingConsent: true, consentVersion: "crop-health-privacy-1" }) }); assert.equal(blocked.status, 503); assert.equal((await blocked.json()).code, "CROP_HEALTH_ANALYSIS_UNAVAILABLE");
        const grouped = await fetch(base + "crop-health/assessments", { method: "POST", headers: farmerHeaders, body: JSON.stringify({ requestId: randomUUID(), imageIds: [imageId], language: "hi", storageConsent: true, processingConsent: true, consentVersion: "crop-health-privacy-1" }) }); assert.equal(grouped.status, 503); assert.equal((await grouped.json()).code, "CROP_HEALTH_ANALYSIS_UNAVAILABLE");
        if (expected === 429) { const deleted = await fetch(base + `crop-health/images/${imageId}/delete`, { method: "POST", headers: farmerHeaders, body: "{}" }); assert.equal(deleted.status, 204); assert.equal((await fetch(base + `crop-health/images/${imageId}/image`, { headers: { cookie: farmerHeaders.cookie } })).status, 404); }
        const res = await fetch(base + "auth/request-otp", {
          method: "POST",
          headers: {
            origin,
            "x-krishiora-csrf": "1",
            "content-type": "application/json",
          },
          body: JSON.stringify({
            phoneNumber: "9876543210",
            preferredLanguage: "hi",
          }),
        });
        assert.equal(res.status, expected);
        assert.equal(
          (await res.json()).code,
          expected === 503 ? "SMS_PROVIDER_UNAVAILABLE" : "RATE_LIMIT_EXCEEDED",
        );
        assert.equal((await fetch(base + "auth/test")).status, 404);
      } finally {
        if (child.exitCode === null) child.kill();
        await closed;
        for (const secret of [
          tokens.access,
          tokens.refresh,
          env.JWT_ACCESS_SECRET,
          env.OTP_HMAC_SECRET,
          env.CROP_HEALTH_STORAGE_KEY,
          farmerTokens.access,
          farmerTokens.refresh,
          image,
          db.uri,
          "9876543210",
        ])
          assert.ok(!output.includes(secret), "sensitive server output");
      }
    }
  },
);
