import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import { disposableMongo } from "./mongo.ts";
import mongoose from "mongoose";
import { createApp } from "../src/app.ts";
import {
  connectDatabase,
  disconnectDatabase,
  isDatabaseReady,
} from "../src/config/database.ts";
import { UserModel } from "../src/modules/users/user.model.ts";
import {
  createPendingUser,
  findUserByPhoneNumber,
  findUserById,
} from "../src/modules/users/user.service.ts";

test(
  "real MongoDB: index, concurrent pending accounts, lookups, readiness and outage",
  { timeout: 90000 },
  async (t) => {
    const mongo = await disposableMongo(t);
    if (!mongo) return;
    t.after(disconnectDatabase);
    assert.equal(await isDatabaseReady(), false);
    const start = connectDatabase(mongo.uri);
    assert.equal(connectDatabase(mongo.uri), start);
    await start;
    const server = createApp("http://localhost:3000", isDatabaseReady).listen(
      0,
      "127.0.0.1",
    );
    t.after(() => server.close());
    await once(server, "listening");
    const address = server.address();
    assert.ok(address && typeof address === "object");
    const root = `http://127.0.0.1:${address.port}/api/v1`;
    const ready = await fetch(root + "/ready");
    assert.equal(ready.status, 200);
    assert.deepEqual(await ready.json(), { status: "ready" });
    const indexes = await UserModel.listIndexes();
    assert.ok(
      indexes.some(
        (index) => index.unique === true && index.key.phoneNumber === 1,
      ),
    );

    const results = await Promise.allSettled(
      ["98765 43210", "+91-98765-43210"].map((phoneNumber) =>
        createPendingUser({ phoneNumber }),
      ),
    );
    assert.equal(
      results.filter((result) => result.status === "fulfilled").length,
      1,
    );
    const failure = results.find((result) => result.status === "rejected");
    assert.equal(failure?.reason.code, "DUPLICATE_PHONE");
    assert.equal(failure?.reason.status, 409);
    assert.equal(await UserModel.countDocuments(), 1);
    const user = await findUserByPhoneNumber("9876543210");
    assert.ok(user);
    assert.equal(user.phoneNumber, "+919876543210");
    assert.equal(user.accountStatus, "PENDING");
    assert.equal(user.phoneVerifiedAt, null);
    assert.equal(user.roles.length, 0);
    assert.ok(user.createdAt instanceof Date && user.updatedAt instanceof Date);
    const found = await findUserById(user.id);
    assert.equal(found?.id, user.id);
    assert.deepEqual(JSON.parse(JSON.stringify(found)), {
      preferredLanguage: "hi",
      onboardingCompleted: false,
    });

    // A conflicting existing index must block startup without being replaced.
    const conflictName = "krishiora_test_conflict";
    const conflict = mongoose.connection
      .getClient()
      .db(conflictName)
      .collection("users");
    await conflict.createIndex({ phoneNumber: 1 });
    await disconnectDatabase();
    assert.equal(mongoose.connection.readyState, 0);
    assert.equal((await fetch(root + "/ready")).status, 503);
    const badIndexUri = mongo.uri.replace("krishiora_test", conflictName);
    await assert.rejects(connectDatabase(badIndexUri), {
      code: "DATABASE_INDEX_ERROR",
    });
    assert.equal(await isDatabaseReady(), false);
    await connectDatabase(mongo.uri);
    const unchanged = await mongoose.connection
      .getClient()
      .db(conflictName)
      .collection("users")
      .listIndexes()
      .toArray();
    assert.ok(
      unchanged.some((index) => index.key.phoneNumber === 1 && !index.unique),
    );
    assert.equal(await isDatabaseReady(), true);
    await mongo.stop();
    const down = await fetch(root + "/ready");
    assert.equal(down.status, 503);
    assert.deepEqual(await down.json(), { status: "unavailable" });
    assert.equal((await fetch(root + "/health")).status, 200);
    await assert.rejects(findUserByPhoneNumber("9876543210"), {
      code: "DATABASE_UNAVAILABLE",
    });
    await disconnectDatabase();
    await assert.rejects(connectDatabase(mongo.uri), {
      code: "DATABASE_UNAVAILABLE",
    });
  },
);
