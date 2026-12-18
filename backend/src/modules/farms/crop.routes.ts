import type { Router } from "express";
import { AppError } from "../../utils/errors.ts";
import { transaction } from "./farm.repository.ts";
import { Farm, LandParcel } from "./farm.model.ts";
import {
  CropMaster,
  CropCycle,
  openStatuses,
  seasons,
  statuses,
} from "./crop.model.ts";
import { fields, id, text, version } from "./farm.validation.ts";
import {
  parseCycle,
  choice,
  checkTransition,
  fits,
  invalid,
} from "./crop.validation.ts";

const safe = "-owner -requestId -__v";
export function registerCrops(router: Router) {
  router.get("/crops", async (req, res) => {
    const owner = req.identity!.id;
    const q = fields(req.query, [
      "page",
      "search",
      "season",
      "status",
      "farmId",
      "parcelId",
      "archived",
      "summary",
    ]);
    const page = Number(choicePage(q.page ?? "1"));
    const scope = {
      owner,
      ...(q.farmId ? { farmId: id(q.farmId) } : {}),
      ...(q.parcelId ? { parcelId: id(q.parcelId) } : {}),
    };
    if (q.summary !== undefined) {
      choice(q.summary, ["1"]);
      const [planned, active, harvested] = await Promise.all(
        (["PLANNED", { $in: ["SOWN", "GROWING"] }, "HARVESTED"] as const).map(
          (status) => CropCycle.countDocuments({ ...scope, status }),
        ),
      );
      res.json({ planned, active, harvested });
      return;
    }
    const masters = await CropMaster.find({}, "_id en hi")
      .sort({ en: 1 })
      .lean();
    const term = text(q.search, 100, true).toLowerCase();
    const filter = {
      ...scope,
      archived: choice(q.archived ?? "0", ["0", "1"]) === "1",
      ...(term
        ? {
            crop: {
              $in: masters
                .filter((m) => (m.en + " " + m.hi).toLowerCase().includes(term))
                .map((m) => m._id),
            },
          }
        : {}),
      ...(q.season !== undefined ? { season: choice(q.season, seasons) } : {}),
      ...(q.status !== undefined ? { status: choice(q.status, statuses) } : {}),
    };
    const items = await CropCycle.find(filter, safe)
      .sort({ sowingDate: -1, _id: -1 })
      .skip((page - 1) * 10)
      .limit(11)
      .lean();
    const farms = await Farm.find({ userId: owner }, "name status")
      .sort({ name: 1 })
      .lean();
    const parcels = await LandParcel.find(
      { farmId: { $in: farms.map((f) => f._id) } },
      "farmId name status area unit",
    )
      .sort({ name: 1 })
      .lean();
    res.json({
      items: items.slice(0, 10),
      more: items.length > 10,
      masters,
      farms,
      parcels,
    });
  });
  router.get("/crops/:cycle", async (req, res) => {
    const item = await CropCycle.findOne(
      { _id: id(req.params.cycle), owner: req.identity!.id },
      safe,
    ).lean();
    if (!item) throw new AppError("FARM_NOT_FOUND");
    res.json(item);
  });
  for (const action of ["create", "edit", "archive"] as const) {
    const method = action === "edit" ? "put" : "post";
    router[method](
      action === "create"
        ? "/crops"
        : action === "edit"
          ? "/crops/:cycle"
          : "/crops/:cycle/archive",
      async (req, res) => {
        const owner = req.identity!.id;
        const parsed =
          action === "archive" ? null : parseCycle(req.body, action === "edit");
        const expected = parsed
          ? parsed.version
          : version(fields(req.body, ["version"]).version);
        const result = await transaction(owner, async (s) => {
          const existing =
            action === "create"
              ? null
              : await CropCycle.findOne({
                  _id: id("cycle" in req.params ? req.params.cycle : null),
                  owner,
                  archived: false,
                }).session(s);
          if (
            action !== "create" &&
            (!existing || existing.version !== expected)
          )
            throw new AppError("FARM_CONFLICT");
          if (
            !existing &&
            parsed &&
            (await CropCycle.exists({
              owner,
              requestId: parsed.requestId,
            }).session(s))
          )
            throw new AppError("FARM_CONFLICT");
          const parcel = await LandParcel.findOne({
            _id: existing?.parcelId ?? parsed?.parcelId,
            status: "ACTIVE",
          }).session(s);
          if (
            !parcel ||
            !(await Farm.exists({
              _id: parcel.farmId,
              userId: owner,
              status: "ACTIVE",
            }).session(s))
          )
            throw new AppError("FARM_NOT_FOUND");
          const cycle =
            existing ??
            new CropCycle({
              owner,
              parcelId: parcel._id,
              farmId: parcel.farmId,
              requestId: parsed?.requestId,
            });
          if (!parsed) {
            if (openStatuses.includes(cycle.status))
              throw new AppError("CYCLE_TRANSITION");
            cycle.archived = true;
          } else {
            const d = parsed.data;
            if (existing) {
              checkTransition(existing.status, d.status);
              if (
                existing.status !== "PLANNED" &&
                (existing.crop !== d.crop ||
                  existing.sowingDate !== d.sowingDate)
              )
                invalid();
            }
            if (d.status === "CANCELLED") cycle.status = d.status;
            else {
              if (!(await CropMaster.exists({ _id: d.crop }).session(s)))
                invalid();
              const rows = await CropCycle.find(
                {
                  parcelId: parcel._id,
                  status: { $ne: "CANCELLED" },
                  _id: { $ne: cycle._id },
                },
                "area unit sowingDate expectedHarvest actualHarvest failureDate",
              )
                .session(s)
                .lean();
              fits([...rows, d], parcel);
              cycle.set(d);
            }
          }
          if (existing) cycle.version++;
          await cycle.save({ session: s });
          return { id: cycle.id, version: cycle.version };
        });
        res.status(action === "create" ? 201 : 200).json(result);
      },
    );
  }
}
function choicePage(value: unknown) {
  if (
    typeof value !== "string" ||
    !/^\d{1,5}$/.test(value) ||
    Number(value) < 1
  )
    invalid();
  return value;
}
