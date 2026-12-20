import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import { createApp } from "../src/app.ts";
import { readAuthConfig } from "../src/config/auth.ts";
import { readAdminAuthConfig } from "../src/config/admin-auth.ts";
import { connectDatabase, disconnectDatabase, isDatabaseReady } from "../src/config/database.ts";
import { disposableMongo } from "./mongo.ts";
import { login } from "../src/modules/auth/session.service.ts";
import { provisionAdmin } from "../src/modules/admin/admin.service.ts";
import { base32Encode, totpCode } from "../src/modules/admin/admin.security.ts";
import { RetailerProfile } from "../src/modules/onboarding/retailer.model.ts";
import { RetailerVerification } from "../src/modules/onboarding/retailer-verification.model.ts";

const hex = () => randomBytes(32).toString("hex");
const setCookie = (headers: Headers, name: string) =>
  (headers.getSetCookie?.() ?? [])
    .map((value) => value.split(";", 1)[0])
    .find((value) => value?.startsWith(name + "="));

test("retailer 9.2-9.4 isolated HTTP lifecycle, privacy and concurrency", { timeout: 120000 }, async (t) => {
  const db = await disposableMongo(t, true);
  if (!db) return;
  t.after(disconnectDatabase);
  await connectDatabase(db.uri);
  const env = {
    NODE_ENV: "test",
    JWT_ACCESS_SECRET: hex(),
    OTP_HMAC_SECRET: hex(),
    ADMIN_JWT_ACCESS_SECRET: hex(),
    ADMIN_MFA_ENCRYPTION_KEY: hex(),
  } as NodeJS.ProcessEnv;
  const auth = readAuthConfig(env);
  const admin = readAdminAuthConfig(env)!;
  const origin = "https://example.invalid";
  const server = createApp(origin, isDatabaseReady, auth, undefined, undefined, undefined, undefined, undefined, admin).listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const base = `http://127.0.0.1:${address.port}/api/v1`;

  const regular = await login(auth, { phoneNumber: "+919876543210", preferredLanguage: "hi" });
  const regularCookie = `kr_access=${regular.access}`;
  const request = (path: string, method = "GET", body?: object, cookie = regularCookie) =>
    fetch(base + path, {
      method,
      headers: {
        origin,
        cookie,
        ...(body ? { "Content-Type": "application/json", "X-Krishiora-CSRF": "1" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });

  assert.equal((await request("/onboarding/select-role", "POST", { role: "RETAILER" })).status, 204);
  const profile = {
    ownerName: "Lifecycle Owner",
    shopName: "Lifecycle Shop",
    businessCategory: "AGRI_INPUTS",
    contactNumber: "+919876543210",
    state: "Uttar Pradesh",
    district: "Meerut",
    villageCity: "Sardhana",
    pinCode: "250001",
    address: "Main Road",
    productCategories: ["SEEDS"],
  };
  assert.equal((await request("/onboarding/retailer", "POST", profile)).status, 204);

  const pdf = Buffer.from("%PDF-1.4\n% isolated test\n%%EOF").toString("base64");
  const submission = await request("/onboarding/retailer/verification", "POST", {
    legalName: "Lifecycle Shop",
    registrationNumber: "TEST-REG-1",
    licences: [],
    documents: [{
      kind: "BUSINESS_REGISTRATION",
      filename: "registration.pdf",
      mimeType: "application/pdf",
      data: pdf,
    }],
  });
  assert.equal(submission.status, 204);
  const retailer = await RetailerProfile.findOne({}).lean().orFail();
  assert.equal(retailer.businessVerificationStatus, "PENDING");
  const verification = await RetailerVerification.findOne({ userId: retailer.userId }).lean().orFail();
  assert.equal(verification.status, "PENDING");
  const documentId = String(verification.documents[0]?._id);
  assert.notEqual(documentId, "undefined");

  const ownerDocument = await request(`/onboarding/retailer/verification/documents/${documentId}`);
  assert.equal(ownerDocument.status, 200);

  const other = await login(auth, { phoneNumber: "+919876543211", preferredLanguage: "hi" });
  const otherDocument = await request(`/onboarding/retailer/verification/documents/${documentId}`, "GET", undefined, `kr_access=${other.access}`);
  assert.equal([403, 404].includes(otherDocument.status), true);

  const adminSecret = base32Encode(randomBytes(20));
  const adminPassword = "Krishi0ra!StrongPassphrase";
  await provisionAdmin({ fullName: "Lifecycle Admin", phoneNumber: "+919876543212", password: adminPassword, totpSecret: adminSecret }, admin);
  const loginAdmin = await fetch(base + "/admin-auth/login", {
    method: "POST",
    headers: { origin, "Content-Type": "application/json", "X-Krishiora-CSRF": "1" },
    body: JSON.stringify({
      phoneNumber: "+919876543212",
      password: adminPassword,
      totp: totpCode(adminSecret, Math.floor(Date.now() / 30000)),
    }),
  });
  assert.equal(loginAdmin.status, 200);
  const adminAccess = setCookie(loginAdmin.headers, "kr_admin_access");
  assert.ok(adminAccess);
  const adminCookie = adminAccess;

  const applications = await fetch(base + "/admin/retailer-verifications?status=PENDING", {
    headers: { origin, cookie: adminCookie },
  });
  assert.equal(applications.status, 200);
  const applicationList = await applications.json();
  const application = applicationList.items.find((item: { userId: string }) => item.userId === String(retailer.userId));
  assert.ok(application);

  const adminDocument = await fetch(`${base}/admin/retailer-verifications/${application.id}/documents/${documentId}`, {
    headers: { origin, cookie: adminCookie },
  });
  assert.equal(adminDocument.status, 200);

  const approve = await fetch(`${base}/admin/retailer-verifications/${application.id}/decision`, {
    method: "POST",
    headers: { origin, cookie: adminCookie, "Content-Type": "application/json", "X-Krishiora-CSRF": "1" },
    body: JSON.stringify({ decision: "APPROVE", reason: "", reviewVersion: 0 }),
  });
  assert.equal(approve.status, 200);
  const staleApprove = await fetch(`${base}/admin/retailer-verifications/${application.id}/decision`, {
    method: "POST",
    headers: { origin, cookie: adminCookie, "Content-Type": "application/json", "X-Krishiora-CSRF": "1" },
    body: JSON.stringify({ decision: "APPROVE", reason: "", reviewVersion: 0 }),
  });
  assert.equal(staleApprove.status, 409);
  const verifiedProfile = await RetailerProfile.findById(retailer._id).lean().orFail();
  assert.equal(verifiedProfile.businessVerificationStatus, "VERIFIED");

  const shopResponse = await request("/onboarding/retailer/shop");
  assert.equal(shopResponse.status, 200);
  const shop = await shopResponse.json();
  const shopProfile = Object.fromEntries(
    Object.entries(shop.profile).filter(([key]) => key !== "businessVerificationStatus"),
  );
  const visible = await request("/onboarding/retailer/shop", "PUT", {
    ...shopProfile,
    openingHours: [],
    serviceCategories: ["SEEDS"],
    availability: "AVAILABLE",
    publicVisible: true,
    profileVersion: shop.profile.profileVersion,
    shopVersion: shop.shop.shopVersion,
  });
  assert.equal(visible.status, 200);

  const shopAgainResponse = await request("/onboarding/retailer/shop");
  const shopAgain = await shopAgainResponse.json();
  const shopProfileAgain = Object.fromEntries(
    Object.entries(shopAgain.profile).filter(([key]) => key !== "businessVerificationStatus"),
  );
  const reVerification = await request("/onboarding/retailer/shop", "PUT", {
    ...shopProfileAgain,
    shopName: "Lifecycle Shop Changed",
    openingHours: [],
    serviceCategories: ["SEEDS"],
    availability: "AVAILABLE",
    publicVisible: false,
    profileVersion: shopAgain.profile.profileVersion,
    shopVersion: shopAgain.shop.shopVersion,
  });
  assert.equal(reVerification.status, 200);
  const reverificationProfile = await RetailerProfile.findById(retailer._id).lean().orFail();
  assert.equal(reverificationProfile.businessVerificationStatus, "NEEDS_RESUBMISSION");
  const reverification = await RetailerVerification.findOne({ userId: retailer.userId }).lean().orFail();
  assert.equal(reverification.status, "NEEDS_RESUBMISSION");
});
