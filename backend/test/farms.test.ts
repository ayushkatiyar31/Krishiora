import test from "node:test";
import sharp from "sharp";
import { cleanCard } from "../src/modules/farms/records.validation.ts";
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
      "activity lifecycle, owner and relationship guards",
      async () => {
        const path = "/activities";
        const body = {
          requestId: randomUUID(),
          farmId,
          parcelId,
          activityType: "sowing",
          scheduledDate: "2024-01-01",
          status: "PLANNED",
          notes: "Field work",
        };
        assert.equal(
          (await request(path, body, "POST", other.cookie)).status,
          404,
        );
        assert.equal(
          (await request(path, { ...body, parcelId: other.user.id })).status,
          404,
        );
        assert.equal(
          (await request(path, { ...body, cropCycleId: other.user.id })).status,
          404,
        );
        assert.equal(
          (await request(path, { ...body, completedDate: "2024-01-02" }))
            .status,
          400,
        );
        assert.equal(
          (
            await request(path, {
              ...body,
              photos: ["data:image/png;base64,bad"],
            })
          ).status,
          400,
        );
        const png = await sharp({
          create: { width: 8, height: 8, channels: 3, background: "green" },
        })
          .png()
          .toBuffer();
        const photoBody = {
          ...body,
          photos: ["data:image/png;base64," + png.toString("base64")],
        };
        const created = await request(path, photoBody);
        assert.equal(created.status, 201);
        const { id: activityId } = await created.json();
        assert.equal(
          (
            await request(
              path + "/" + activityId,
              undefined,
              "GET",
              other.cookie,
            )
          ).status,
          404,
        );
        assert.equal(
          (
            await request(
              path + "/" + activityId + "/photos",
              undefined,
              "GET",
              other.cookie,
            )
          ).status,
          404,
        );
        const images = await (
          await request(path + "/" + activityId + "/photos")
        ).json();
        assert.equal(images.photos.length, 1);
        assert.match(images.photos[0], /^data:image\/jpeg;base64,/);
        const listing = await (await request(path + "?status=OVERDUE")).json();
        assert.ok(
          listing.items.some(
            (row: { _id: string; overdue: boolean }) =>
              row._id === activityId && row.overdue,
          ),
        );
        const changed = {
          activityType: "sowing",
          scheduledDate: "2024-01-01",
          status: "COMPLETED",
          completedDate: "2024-01-02",
          notes: "Done",
          version: 1,
        };
        const pair = await Promise.all([
          request(path + "/" + activityId, changed, "PUT"),
          request(path + "/" + activityId, changed, "PUT"),
        ]);
        assert.deepEqual(pair.map((r) => r.status).sort(), [200, 409]);
        assert.equal(
          (await request(path + "/" + activityId, changed, "PUT")).status,
          409,
        );
        assert.equal(
          (await request(path + "/" + activityId + "/archive", { version: 2 }))
            .status,
          200,
        );
        assert.equal((await request(path + "?archived=1")).status, 200);
      },
    );
    await t.test(
      "crop lifecycle, mixed area, owner and historical isolation",
      async () => {
        const data = {
          crop: "wheat",
          variety: "A",
          season: "RABI",
          area: 2,
          unit: "HECTARE",
          sowingDate: "2024-01-01",
          expectedHarvest: "2024-04-01",
          status: "PLANNED",
        };
        const create = (extra: object = {}, cookie = first.cookie) =>
          request(
            "/crops",
            { ...data, parcelId, requestId: randomUUID(), ...extra },
            "POST",
            cookie,
          );
        assert.equal((await create({}, other.cookie)).status, 404);
        assert.equal((await create({}, retailer.cookie)).status, 403);
        for (const bad of [
          { crop: "invalid" },
          { expectedHarvest: "2023-01-01" },
          { actualYield: 1 },
          { sowingDate: "2024-02-30" },
          { area: -1 },
          {
            status: "SOWN",
            sowingDate: "2099-01-01",
            expectedHarvest: "2099-02-01",
          },
        ])
          assert.equal((await create(bad)).status, 400);
        const pair = await Promise.all([create(), create()]);
        assert.deepEqual(pair.map((r) => r.status).sort(), [201, 409]);
        const path = "/crops/" + (await pair.find((r) => r.ok)!.json()).id;
        const update = (version: number, status: string, extra: object = {}) =>
          request(path, { ...data, status, version, ...extra }, "PUT");
        assert.equal(
          (await request(path, undefined, "GET", other.cookie)).status,
          404,
        );
        assert.equal(
          (await request("/" + farmId + "/archive", { version: 4 })).status,
          409,
        );
        assert.equal(
          (
            await request(
              "/" + farmId + "/parcels/" + parcelId,
              {
                farmVersion: 4,
                version: 2,
                name: "East",
                area: 1,
                unit: "HECTARE",
              },
              "PUT",
            )
          ).status,
          409,
        );
        const mixed = await create({ area: 1, crop: "rice" });
        assert.equal(mixed.status, 201);
        assert.equal((await create({ area: 0.1 })).status, 409);
        assert.equal((await update(1, "GROWING")).status, 409);
        assert.equal((await update(1, "SOWN")).status, 200);
        assert.equal((await update(1, "GROWING")).status, 409);
        assert.equal((await update(2, "GROWING")).status, 200);
        assert.equal(
          (
            await update(3, "HARVESTED", {
              actualHarvest: "2024-04-02",
              actualYield: 10,
            })
          ).status,
          400,
        );
        assert.equal(
          (
            await update(3, "HARVESTED", {
              actualHarvest: "2024-04-02",
              actualYield: 10,
              yieldUnit: "kg",
            })
          ).status,
          200,
        );
        assert.equal((await update(4, "SOWN")).status, 409);
        const list = await (
          await request("/crops?season=RABI&search=" + encodeURIComponent("गेहूँ"))
        ).json();
        assert.equal(list.items.length, 1);
        assert.equal(list.items[0].actualYield, 10);
        assert.equal(
          list.masters.filter((m: { _id: string }) => m._id === "wheat").length,
          1,
        );
        assert.equal(
          (await request(path + "/archive", { version: 4 })).status,
          200,
        );
        assert.equal((await create({ area: 2 })).status, 409);
        assert.equal(
          (await (await request("/crops?archived=1")).json()).items.length,
          1,
        );
        assert.equal(
          (
            await request(
              "/crops/" + (await mixed.json()).id,
              {
                ...data,
                area: 1,
                crop: "rice",
                version: 1,
                status: "CANCELLED",
              },
              "PUT",
            )
          ).status,
          200,
        );
        assert.equal(
          (
            await create({
              sowingDate: "2024-04-03",
              expectedHarvest: "2024-08-01",
              status: "FAILED",
              failureDate: "2024-06-01",
            })
          ).status,
          201,
        );
        assert.equal(
          (await (await request("/crops?summary=1")).json()).harvested,
          1,
        );
        // The archived harvest still occupies its last day, and the failed
        // crop releases its share the day after the recorded loss.
        for (const day of ["2024-04-02", "2024-06-01"]) {
          assert.equal(
            (
              await create({
                sowingDate: day,
                expectedHarvest: day,
                area: 3,
              })
            ).status,
            409,
          );
        }
        for (let n = 1; n <= 11; n++) {
          const day = "2024-07-" + String(n).padStart(2, "0");
          const response = await create({
            area: 3,
            season: "KHARIF",
            status: "HARVESTED",
            sowingDate: day,
            expectedHarvest: day,
            actualHarvest: day,
          });
          assert.equal(response.status, 201);
        }
        const filtered =
          "/crops?season=KHARIF&status=HARVESTED&parcelId=" + parcelId;
        const firstPage = await (await request(filtered)).json();
        const secondPage = await (await request(filtered + "&page=2")).json();
        assert.equal(firstPage.items.length, 10);
        assert.equal(firstPage.more, true);
        assert.equal(secondPage.items.length, 1);
        assert.equal(secondPage.items[0].sowingDate, "2024-07-01");
        assert.equal(secondPage.more, false);
      },
    );
    await t.test(
      "soil history, private cards and irrigation share a parcel revision",
      async () => {
        const path = "/" + farmId + "/parcels/" + parcelId + "/records";
        const get = async () => (await request(path)).json();
        const data = {
          source: "LAB",
          ph: 0,
          organicCarbon: { value: 0.5, unit: "%" },
          nitrogen: { value: 20, unit: "kg/ha" },
          testDate: "2025-01-01",
        };
        const png = await sharp({
          create: { width: 8, height: 8, channels: 3, background: "green" },
        })
          .png()
          .toBuffer();
        const card = "data:image/png;base64," + png.toString("base64");
        for (const bad of [
          card.replace("png", "jpeg"),
          "data:image/png;base64,PHN2Zz4=",
          card.slice(0, -8),
          "A".repeat(2800001),
        ])
          await assert.rejects(cleanCard(bad));
        for (const invalid of [
          { ph: 15 },
          { testDate: "2025-02-30" },
          { source: "VERIFIED" },
          { nitrogen: { value: 1 } },
          { userId: "bad" },
        ])
          assert.equal(
            (
              await request(path + "/soil", {
                version: 1,
                data: { ...data, ...invalid },
              })
            ).status,
            400,
          );
        assert.equal(
          (await request(path + "/soil", { version: 1, data, card: "fake" }))
            .status,
          400,
        );
        assert.equal(
          (await request(path, undefined, "GET", other.cookie)).status,
          404,
        );
        assert.equal(
          (
            await request(
              path + "/soil",
              { version: 1, data },
              "POST",
              other.cookie,
            )
          ).status,
          404,
        );
        assert.equal(
          (await request(path, undefined, "GET", retailer.cookie)).status,
          403,
        );
        const results = await Promise.all(
          [1, 2].map(() => request(path + "/soil", { version: 1, data, card })),
        );
        assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
        const firstTest = (await get()).tests[0];
        assert.equal(firstTest.ph, 0);
        assert.equal(firstTest.card, undefined);
        assert.equal(firstTest.potassium, undefined);
        const row = path + "/soil/" + firstTest._id;
        assert.equal(
          (await request(row + "/card", undefined, "GET", other.cookie)).status,
          404,
        );
        assert.match(
          (await (await request(row + "/card")).json()).card,
          /^data:image\/jpeg;base64,/,
        );
        assert.equal(
          (
            await request(
              row,
              { version: 2, data: { ...data, ph: 6.5 } },
              "PUT",
            )
          ).status,
          200,
        );
        await request(path + "/soil", {
          version: 3,
          data: { source: "FARMER", soilType: "Clay" },
        });
        const history = await get();
        assert.equal(history.tests.length, 2);
        assert.equal(history.tests[1].ph, 6.5);
        assert.equal(history.tests[1].hasCard, true);
        assert.equal((await request(row + "/card")).status, 200);
        assert.equal(history.tests[0].ph, undefined);
        const water = path + "/irrigation";
        assert.equal(
          (await request(water, { version: 4, data: { method: "Drip" } }))
            .status,
          200,
        );
        const profile = water + "/" + (await get()).irrigation._id;
        assert.equal(
          (await request(water, { version: 5, data: { method: "Other" } }))
            .status,
          409,
        );
        assert.equal(
          (
            await request(
              profile,
              { version: 5, data: { frequency: "Weekly" } },
              "PUT",
            )
          ).status,
          200,
        );
        assert.equal((await get()).irrigation.method, undefined);
        await request(profile + "/archive", { version: 6 });
        await request(row + "/archive", { version: 7 });
        assert.equal((await get()).irrigation, null);
        assert.equal((await get()).tests.length, 1);
        assert.equal((await request(row + "/card")).status, 404);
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
        const frozen = `/${farmId}/parcels/${parcelId}/records`;
        const snapshot = await (await request(frozen)).json();
        assert.equal(snapshot.writable, false);
        assert.equal(snapshot.tests.length, 1);
        assert.equal(
          (
            await request(frozen + "/irrigation", {
              version: snapshot.version,
              data: { method: "Drip" },
            })
          ).status,
          409,
        );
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
