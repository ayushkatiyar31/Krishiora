import assert from "node:assert/strict";
import { test } from "node:test";
import mongoose from "mongoose";
import { readConfig } from "../src/config/env.ts";
import { UserModel, serializeUser } from "../src/modules/users/user.model.ts";
import {
  publicRegistrationRoles,
  roles,
} from "../src/modules/users/user.types.ts";
import { normalizePhoneNumber } from "../src/modules/users/user.validation.ts";
import {
  createPendingUser,
  findUserById,
  findUserByPhoneNumber,
} from "../src/modules/users/user.service.ts";
import { databaseError } from "../src/utils/errors.ts";

const phoneNumber = "+919876543210";

test("configuration accepts local and Atlas application URIs and rejects unsafe defaults", () => {
  const env = { PORT: "4000", FRONTEND_ORIGIN: "http://localhost:3000" };
  assert.throws(
    () =>
      readConfig({
        ...env,
        FRONTEND_ORIGIN: "https://*.example.invalid",
        MONGODB_URI: "mongodb://127.0.0.1:27017/test",
      }),
    /FRONTEND_ORIGIN/,
  );
  for (const uri of [
    "mongodb://127.0.0.1:27017/krishiora",
    "mongodb+srv://cluster.example.invalid/krishiora?retryWrites=true",
  ]) {
    assert.equal(readConfig({ ...env, MONGODB_URI: uri }).mongoUri, uri);
  }
  for (const uri of [
    undefined,
    "",
    "http://example.invalid/db",
    "mongodb://localhost",
    "mongodb://localhost/admin",
    "mongodb://localhost/?authSource=admin",
  ]) {
    assert.throws(
      () => readConfig({ ...env, MONGODB_URI: uri }),
      /MONGODB_URI/,
    );
  }
});

test("Indian mobile normalization is idempotent and rejects unsupported input", () => {
  for (const value of [
    "9876543210",
    " 98765 43210 ",
    "+91-98765-43210",
    "+91 98765 43210",
    phoneNumber,
  ]) {
    assert.equal(normalizePhoneNumber(value), phoneNumber);
  }
  for (const value of [
    "1234567890",
    "6123456789",
    "09987654321",
    "+1 9876543210",
    "+44 9876543210",
    "987654321",
    "98765--43210",
    "9876543210ext",
    "98765432101",
    null,
    9876543210,
    { $ne: null },
  ]) {
    assert.throws(() => normalizePhoneNumber(value), {
      code: "INVALID_PHONE_NUMBER",
    });
  }
});

test("schema normalizes phone, enforces all account defaults and protects JSON", async () => {
  const doc = new UserModel({
    phoneNumber: "98765-43210",
    fullName: "  Example  ",
  });
  await doc.validate();
  assert.equal(doc.phoneNumber, phoneNumber);
  assert.equal(doc.fullName, "Example");
  assert.equal(doc.accountStatus, "PENDING");
  assert.equal(doc.preferredLanguage, "hi");
  assert.equal(doc.phoneVerifiedAt, null);
  assert.equal(doc.lastLoginAt, null);
  assert.equal(doc.onboardingCompleted, false);
  assert.deepEqual([...doc.roles], []);
  const safe = { preferredLanguage: "hi", onboardingCompleted: false };
  assert.deepEqual(serializeUser(doc), safe);
  assert.deepEqual(JSON.parse(JSON.stringify(doc)), safe);
  assert.deepEqual(doc.toObject(), safe);
});

test("only defined roles, unique arrays and supported languages and states are allowed", async () => {
  assert.deepEqual(publicRegistrationRoles, ["FARMER", "RETAILER"]);
  assert.deepEqual(roles, [
    "FARMER",
    "RETAILER",
    "ADMIN",
    "EXPERT",
    "BUYER",
    "FPO",
  ]);
  await new UserModel({
    phoneNumber,
    roles: [...roles],
    preferredLanguage: "en",
  }).validate();
  for (const change of [
    { phoneNumber: null },
    { phoneNumber: "invalid" },
    { phoneNumber: 9876543210 },
    { roles: null },
    { roles: "ADMIN" },
    { roles: ["ROOT"] },
    { roles: ["FARMER", "FARMER"] },
    { roles: [null] },
    { preferredLanguage: "fr" },
    { accountStatus: "VERIFIED" },
  ]) {
    await assert.rejects(
      new UserModel({ phoneNumber, ...change }).validate(),
      mongoose.Error.ValidationError,
    );
  }
  assert.throws(
    () => new UserModel({ phoneNumber, unrecognized: true }),
    mongoose.Error.StrictModeError,
  );
});

test("service rejects mass assignment and non-scalar query inputs before any database operation", async () => {
  assert.equal(mongoose.connection.readyState, 0);
  for (const extra of [
    { roles: ["ADMIN"] },
    { phoneVerifiedAt: new Date() },
    { accountStatus: "ACTIVE" },
    { onboardingCompleted: true },
    { fullName: { $ne: null } },
    { preferredLanguage: "de" },
    { _id: "x" },
    { lastLoginAt: new Date() },
  ]) {
    await assert.rejects(createPendingUser({ phoneNumber, ...extra }), {
      code: "INVALID_USER_INPUT",
    });
  }
  await assert.rejects(findUserById({ $ne: null }), {
    code: "INVALID_USER_INPUT",
  });
  await assert.rejects(findUserByPhoneNumber({ $regex: ".*" }), {
    code: "INVALID_PHONE_NUMBER",
  });
  await assert.rejects(createPendingUser({ phoneNumber }), {
    code: "DATABASE_UNAVAILABLE",
  });
  assert.equal(mongoose.connection.readyState, 0);
});

test("database errors have stable codes without raw error messages", () => {
  const duplicate = new mongoose.mongo.MongoServerError({
    code: 11000,
    keyPattern: { phoneNumber: 1 },
    errmsg: phoneNumber,
  });
  const safe = databaseError(duplicate);
  assert.equal(safe.code, "DUPLICATE_PHONE");
  assert.equal(safe.status, 409);
  assert.ok(!JSON.stringify(safe).includes(phoneNumber));
  assert.equal(
    databaseError(new mongoose.Error.ValidationError()).code,
    "VALIDATION_FAILED",
  );
  assert.equal(
    databaseError(new mongoose.mongo.MongoNetworkError("private")).code,
    "DATABASE_UNAVAILABLE",
  );
  assert.equal(
    databaseError(new Error("private")).code,
    "DATABASE_OPERATION_FAILED",
  );
});
