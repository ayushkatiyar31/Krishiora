import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { parseEnv } from "node:util";

test("the committed setup template contains no database or signing credentials", () => {
  const source = readFileSync(new URL("../.env.example", import.meta.url), "utf8");
  const env = parseEnv(source);
  // Compare booleans so failed assertions never echo a credential into CI.
  assert.ok(env.MONGODB_URI === "mongodb://127.0.0.1:27017/krishiora");
  assert.ok(env.JWT_ACCESS_SECRET === "" && env.OTP_HMAC_SECRET === "");
  assert.ok(env.SMS_PROVIDER === "disabled");
  assert.ok(!/mongodb(?:\+srv)?:\/\/[^\s/]*@/i.test(source));
  assert.ok(!/(?:JWT_ACCESS_SECRET|OTP_HMAC_SECRET)[ \t]*=[ \t]*\S/m.test(source));
});
