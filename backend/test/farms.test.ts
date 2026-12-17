import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { createApp } from "../src/app.ts";
import { readAuthConfig } from "../src/config/auth.ts";
import {
  connectDatabase,
  disconnectDatabase,
  isDatabaseReady,
} from "../src/config/database.ts";
import { login } from "../src/modules/auth/session.service.ts";
import { UserModel } from "../src/modules/users/user.model.ts";
import { Farm, LandParcel } from "../src/modules/farms/farm.model.ts";
import { areaTotals } from "../src/modules/farms/farm.repository.ts";
import {
  parseFarm,
  parseParcel,
} from "../src/modules/farms/farm.validation.ts";
import { disposableMongo } from "./mongo.ts";

const farmInput = {
  name: "North field",
  state: "Uttar Pradesh",
  district: "Meerut",
  village: "Sardhana",
  ownershipType: "OWNED",
};
test("farm validation and verified-unit area totals", () => {
  assert.equal(parseFarm(farmInput).data.name, "North field");
  for (const input of [
    { ...farmInput, userId: "forged" },
    { ...farmInput, latitude: 90 },
    { ...farmInput, latitude: 91, longitude: 0 },
    { ...farmInput, status: "ARCHIVED" },
    { ...farmInput, ownershipType: "other" },
    { ...farmInput, name: " " },
  ])
    assert.throws(() => parseFarm(input));
  for (const area of [0, -1, Infinity, NaN, "2", 1000001])
    assert.throws(() =>
      parseParcel({ name: "A", area, unit: "ACRE", farmVersion: 1 }),
    );
  assert.throws(() =>
    parseParcel({
      name: "A",
      area: 1,
      unit: "BIGHA",
      farmVersion: 1,
      conversionFactor: 1,
    }),
  );
  assert.deepEqual(
    areaTotals([
      { area: 1, unit: "ACRE" },
      { area: 2, unit: "HECTARE" },
      { area: 3, unit: "BIGHA" },
    ]),
    {
      byUnit: { ACRE: 1, HECTARE: 2, BIGHA: 3 },
      hectares: 2.40468564224,
      complete: false,
    },
  );
  assert.deepEqual(areaTotals([]), { byUnit: {}, hectares: 0, complete: true });
});
test(
  "farm HTTP CRUD, isolation, transactions and archival on disposable replica set",
  { timeout: 90000 },
  async (t) => {
    const db = await disposableMongo(t, true);
    if (!db) return;
    t.after(disconnectDatabase);
    await connectDatabase(db.uri);
    const config = readAuthConfig({
      NODE_ENV: "test",
      JWT_ACCESS_SECRET: randomBytes(32).toString("hex"),
      OTP_HMAC_SECRET: randomBytes(32).toString("hex"),
    });
    const origin = "https://example.invalid";
    const server = createApp(origin, isDatabaseReady, config).listen(
      0,
      "127.0.0.1",
    );
    t.after(() => server.close());
    await once(server, "listening");
    const address = server.address();
    assert.ok(address && typeof address === "object");
    const base = `http://127.0.0.1:${address.port}/api/v1/farms`;
    async function account(
      phoneNumber: string,
      role: "FARMER" | "RETAILER",
      active = true,
    ) {
      const token = await login(config, {
        phoneNumber,
        preferredLanguage: "en",
      });
      const user = await UserModel.findOneAndUpdate(
        { phoneNumber },
        {
          roles: [role],
          accountStatus: active ? "ACTIVE" : "PENDING",
          onboardingCompleted: active,
        },
        { returnDocument: "after" },
      ).orFail();
      const regular = active
        ? await login(config, { phoneNumber, preferredLanguage: "en" })
        : token;
      return {
        user,
        cookie: "kr_access=" + regular.access,
        onboardingCookie: "kr_access=" + token.access,
      };
    }
    const first = await account("+919876543210", "FARMER");
    const other = await account("+919876543211", "FARMER");
    const retailer = await account("+919876543212", "RETAILER");
    const pending = await account("+919876543213", "FARMER", false);
    async function request(
      path = "",
      body?: object,
      method = body ? "POST" : "GET",
      cookie = first.cookie,
      extra = {},
    ) {
      return fetch(base + path, {
        method,
        headers: {
          origin,
          cookie,
          "Content-Type": "application/json",
          "X-Krishiora-CSRF": "1",
          ...extra,
        },
        body: body ? JSON.stringify(body) : undefined,
      });
    }
    await t.test("authorization, CSRF and strict ownership input", async () => {
      assert.equal(
        (await request("", undefined, "GET", first.onboardingCookie)).status,
        403,
      );
      assert.equal((await request("", undefined, "GET", "")).status, 401);
      for (const who of [retailer, pending])
        assert.equal(
          (await request("", undefined, "GET", who.cookie)).status,
          403,
        );
      assert.equal(
        (
          await request(
            "",
            { ...farmInput, requestId: randomUUID() },
            "POST",
            first.cookie,
            { origin: "https://evil.invalid" },
          )
        ).status,
        403,
      );
      assert.equal(
        (
          await request("", {
            ...farmInput,
            requestId: randomUUID(),
            userId: other.user.id,
          })
        ).status,
        400,
      );
      assert.equal((await request("?page=-1")).status, 400);
      assert.equal((await request("?search[$ne]=x")).status, 400);
    });
    let farmId = "";
    await t.test(
      "idempotent concurrent creation, safe serialization and search",
      async () => {
        const body = { ...farmInput, requestId: randomUUID() };
        const responses = await Promise.all([
          request("", body),
          request("", body),
        ]);
        assert.deepEqual(
          responses.map((r) => r.status),
          [201, 201],
        );
        const [a, b] = await Promise.all(responses.map((r) => r.json()));
        farmId = a.id;
        assert.equal(a.id, b.id);
        assert.equal(a.version, 1);
        assert.equal(a.userId, undefined);
        assert.equal(a.requestId, undefined);
        assert.equal(a._id, undefined);
        assert.equal(await Farm.countDocuments({ userId: first.user._id }), 1);
        assert.equal((await (await request("?search=north")).json()).total, 1);
        assert.equal((await (await request("?search=.*")).json()).total, 0);
        assert.equal(
          (await (await request("", undefined, "GET", other.cookie)).json())
            .total,
          0,
        );
        assert.equal(
          (await request("/" + farmId, undefined, "GET", other.cookie)).status,
          404,
        );
        assert.equal(
          (
            await request(
              "/" + farmId,
              { ...farmInput, version: 1 },
              "PUT",
              other.cookie,
            )
          ).status,
          409,
        );
      },
    );
    const read = async () => (await request("/" + farmId)).json();
    let parcelId = "";
    await t.test(
      "concurrent parcel creation, update conflicts and area calculations",
      async () => {
        const body = {
          name: "East parcel",
          area: 2,
          unit: "ACRE",
          farmVersion: 1,
        };
        const responses = await Promise.all([
          request(`/${farmId}/parcels`, body),
          request(`/${farmId}/parcels`, body),
        ]);
        assert.deepEqual(responses.map((r) => r.status).sort(), [201, 409]);
        const view = await read();
        parcelId = view.parcels.items[0].id;
        assert.equal(view.version, 2);
        assert.equal(view.parcels.total, 1);
        assert.equal(view.totals.hectares, 0.80937128448);
        assert.equal(
          (
            await request(
              `/${farmId}/parcels`,
              { ...body, farmVersion: 2 },
              "POST",
              other.cookie,
            )
          ).status,
          409,
        );
        const writes = await Promise.all(
          [1, 2].map(() =>
            request(
              `/${farmId}/parcels/${parcelId}`,
              { ...body, area: 3, unit: "HECTARE", version: 1, farmVersion: 2 },
              "PUT",
            ),
          ),
        );
        assert.deepEqual(writes.map((r) => r.status).sort(), [200, 409]);
        const updated = await read();
        assert.equal(updated.version, 3);
        assert.equal(updated.totals.hectares, 3);
        assert.equal(
          (
            await request(`/${farmId}/parcels`, {
              name: "Regional",
              area: 5,
              unit: "BIGHA",
              farmVersion: 3,
            })
          ).status,
          201,
        );
        const regional = await read();
        assert.equal(regional.totals.complete, false);
        assert.equal(regional.totals.hectares, 3);
        assert.equal(regional.totals.byUnit.BIGHA, 5);
      },
    );
    await t.test(
      "transaction rollback and parent version protection",
      async () => {
        const before = await read();
        assert.equal(
          (
            await request(
              `/${farmId}/parcels/000000000000000000000001/archive`,
              { farmVersion: before.version, version: 1 },
            )
          ).status,
          409,
        );
        assert.equal((await read()).version, before.version);
        const writes = await Promise.all(
          [1, 2].map(() =>
            request(
              "/" + farmId,
              {
                ...farmInput,
                name: "Updated field",
                latitude: 28,
                longitude: 77,
                version: before.version,
              },
              "PUT",
            ),
          ),
        );
        assert.deepEqual(writes.map((r) => r.status).sort(), [200, 409]);
        let current = await read();
        assert.equal(current.latitude, 28);
        assert.equal(
          (
            await request(
              "/" + farmId,
              { ...farmInput, version: current.version },
              "PUT",
            )
          ).status,
          200,
        );
        current = await read();
        assert.equal(current.latitude, undefined);
      },
    );
    await t.test(
      "archive retains records, excludes area, and serializes with parcel writes",
      async () => {
        let current = await read();
        assert.equal(
          (
            await request(`/${farmId}/parcels/${parcelId}/archive`, {
              farmVersion: current.version,
              version: 2,
            })
          ).status,
          200,
        );
        current = await read();
        assert.equal(current.totals.hectares, 0);
        assert.equal(current.parcels.total, 1);
        assert.equal(
          (await (await request(`/${farmId}?status=ARCHIVED`)).json()).parcels
            .total,
          1,
        );
        const results = await Promise.all([
          request(`/${farmId}/archive`, { version: current.version }),
          request(`/${farmId}/parcels`, {
            name: "Racing parcel",
            area: 1,
            unit: "ACRE",
            farmVersion: current.version,
          }),
        ]);
        assert.equal(results.filter((r) => r.status === 409).length, 1);
        current = await read();
        if (current.status === "ACTIVE")
          await request(`/${farmId}/archive`, { version: current.version });
        current = await read();
        assert.equal(current.status, "ARCHIVED");
        assert.equal(
          (
            await request(`/${farmId}/parcels`, {
              name: "Blocked",
              area: 1,
              unit: "ACRE",
              farmVersion: current.version,
            })
          ).status,
          409,
        );
        assert.equal((await (await request()).json()).total, 0);
        assert.equal(
          (await (await request("?status=ARCHIVED")).json()).total,
          1,
        );
        assert.ok((await LandParcel.countDocuments()) >= 2);
      },
    );
    await t.test("pagination and live account revocation", async () => {
      for (let n = 0; n < 13; n++)
        await request("", {
          ...farmInput,
          name: "Farm " + n,
          requestId: randomUUID(),
        });
      assert.equal((await (await request()).json()).items.length, 12);
      const second = await (await request("?page=2")).json();
      assert.equal(second.items.length, 1);
      assert.equal(second.total, 13);
      await UserModel.updateOne(
        { _id: first.user._id },
        { accountStatus: "SUSPENDED" },
      );
      assert.equal((await request()).status, 403);
      const indexes = await Farm.collection.indexes();
      assert.ok(
        indexes.some(
          (i) => i.unique && i.key.userId === 1 && i.key.requestId === 1,
        ),
      );
    });
  },
);
