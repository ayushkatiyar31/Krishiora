import express, { type Router, type Request } from "express";
import mongoose, { type ClientSession } from "mongoose";
import { AppError, databaseError } from "../../utils/errors.ts";
import { Farm, LandParcel } from "./farm.model.ts";
import { transaction } from "./farm.repository.ts";
import { fields, id, version } from "./farm.validation.ts";
import { cleanCard, soil, irrigation } from "./records.validation.ts";
import { ParcelRecord } from "./records.model.ts";

const base = "/:id/parcels/:parcelId/records";
const projection = "-parcelId -__v -archived -updatedAt";
async function owned(req: Request, s: ClientSession) {
  const farm = await Farm.findOne({
    _id: id(req.params.id),
    userId: req.identity!.id,
  }).session(s);
  if (!farm) throw new AppError("FARM_NOT_FOUND");
  const parcel = await LandParcel.findOne({
    _id: id(req.params.parcelId),
    farmId: farm._id,
  }).session(s);
  if (!parcel) throw new AppError("FARM_NOT_FOUND");
  return {
    parcel,
    writable: farm.status === "ACTIVE" && parcel.status === "ACTIVE",
  };
}
async function snapshot<T>(fn: (s: ClientSession) => Promise<T>) {
  try {
    return await mongoose.connection.transaction(fn, {
      readConcern: { level: "snapshot" },
      readPreference: "primary",
    });
  } catch (err) {
    if (err instanceof mongoose.mongo.MongoServerError && err.code === 20)
      throw new AppError("TRANSACTIONS_UNAVAILABLE");
    throw databaseError(err);
  }
}
export function registerRecords(router: Router) {
  router.get(base, async (req, res) => {
    const { page = "1" } = fields(req.query, ["page"]);
    if (typeof page !== "string" || !/^\d{1,5}$/.test(page) || Number(page) < 1)
      throw new AppError("VALIDATION_FAILED");
    res.json(
      await snapshot(async (s) => {
        const { parcel, writable } = await owned(req, s);
        const where = { parcelId: parcel._id, archived: false };
        const tests = await ParcelRecord.find(
          { ...where, kind: "soil" },
          projection,
        )
          .sort({ _id: -1 })
          .skip((Number(page) - 1) * 10)
          .limit(11)
          .session(s)
          .lean();
        const water = await ParcelRecord.findOne(
          { ...where, kind: "irrigation" },
          projection,
        )
          .session(s)
          .lean();
        return {
          version: parcel.recordsVersion,
          writable,
          tests: tests.slice(0, 10),
          more: tests.length > 10,
          irrigation: water,
        };
      }),
    );
  });
  router.get(base + "/soil/:record/card", async (req, res) => {
    const card = await snapshot(async (s) => {
      const { parcel } = await owned(req, s);
      const row = await ParcelRecord.findOne({
        parcelId: parcel._id,
        kind: "soil",
        archived: false,
        _id: id(req.params.record),
      })
        .select("+card")
        .session(s);
      if (!row?.card) throw new AppError("FARM_NOT_FOUND");
      return row.card.toString("base64");
    });
    res.json({ card: "data:image/jpeg;base64," + card });
  });
  for (const kind of ["soil", "irrigation"] as const) {
    const parser = express.json({
      limit: kind === "soil" ? "3mb" : "4kb",
      inflate: false,
    });
    for (const action of ["create", "edit", "archive"] as const) {
      const path =
        base +
        "/" +
        kind +
        (action === "create" ? "" : "/:record") +
        (action === "archive" ? "/archive" : "");
      const method = action === "edit" ? "put" : "post";
      router[method](path, parser, async (req, res) => {
        const archive = action === "archive";
        const body = fields(
          req.body,
          archive
            ? ["version"]
            : kind === "soil"
              ? ["version", "data", "card"]
              : ["version", "data"],
        );
        const expected = version(body.version);
        const data = archive
          ? {}
          : kind === "soil"
            ? soil(body.data)
            : irrigation(body.data);
        const card =
          body.card === undefined || body.card === null
            ? body.card
            : await cleanCard(body.card);
        await transaction(req.identity!.id, async (s) => {
          const { parcel, writable } = await owned(req, s);
          if (!writable || parcel.recordsVersion !== expected)
            throw new AppError("FARM_CONFLICT");
          const where = { kind, parcelId: parcel._id, archived: false };
          const existing =
            action === "create"
              ? null
              : await ParcelRecord.findOne({
                  ...where,
                  _id: id(req.params.record),
                }).session(s);
          if (action !== "create" && !existing)
            throw new AppError("FARM_CONFLICT");
          if (
            action === "create" &&
            kind === "irrigation" &&
            (await ParcelRecord.exists(where).session(s))
          )
            throw new AppError("FARM_CONFLICT");
          const record = existing ?? new ParcelRecord(where);
          if (archive) {
            record.archived = true;
            record.card = undefined;
            record.hasCard = false;
          } else {
            if (card !== undefined) {
              record.card = card ?? undefined;
              record.hasCard = !!card;
            }
            if (
              kind === "soil" &&
              Object.keys(data).length === 1 &&
              !record.hasCard
            )
              throw new AppError("VALIDATION_FAILED");
            const keys =
              kind === "soil"
                ? [
                    "source",
                    "soilType",
                    "ph",
                    "testDate",
                    "organicCarbon",
                    "nitrogen",
                    "phosphorus",
                    "potassium",
                  ]
                : ["method", "waterSource", "availability", "frequency"];
            for (const key of keys) record.set(key, data[key]);
          }
          await record.save({ session: s });
          parcel.recordsVersion = expected + 1;
          await parcel.save({ session: s });
        });
        res.json({ version: expected + 1 });
      });
    }
  }
}
