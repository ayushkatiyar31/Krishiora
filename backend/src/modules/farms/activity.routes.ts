import express, { type Router } from "express";
import { AppError } from "../../utils/errors.ts";
import { transaction } from "./farm.repository.ts";
import { Farm, LandParcel } from "./farm.model.ts";
import { CropCycle, CropMaster } from "./crop.model.ts";
import {
  ActivityType,
  FarmActivity,
  activityStatuses,
} from "./activity.model.ts";
import { fields, id, text, version } from "./farm.validation.ts";
import {
  activityDate,
  indiaToday,
  invalidActivity,
  parseActivity,
} from "./activity.validation.ts";

const safe = "-owner -requestId -__v -photos";
export function registerActivities(parent: Router) {
  const router = express.Router();
  parent.use("/activities", router);
  router.use(express.json({ limit: "9mb", inflate: false }));
  router.get("/", async (req, res) => {
    const owner = req.identity!.id;
    const q = fields(req.query, [
      "page",
      "farmId",
      "parcelId",
      "cropCycleId",
      "crop",
      "activityType",
      "from",
      "to",
      "status",
      "archived",
      "summary",
    ]);
    const scope = {
      owner,
      ...(q.farmId ? { farmId: id(q.farmId) } : {}),
      ...(q.parcelId ? { parcelId: id(q.parcelId) } : {}),
      ...(q.cropCycleId ? { cropCycleId: id(q.cropCycleId) } : {}),
    };
    const today = indiaToday();
    const masters = await ActivityType.find({}, "_id en hi")
      .sort({ en: 1 })
      .lean();
    if (q.summary !== undefined) {
      if (q.summary !== "1") invalidActivity();
      const base = { ...scope, archived: false };
      const [upcoming, overdue, completed] = await Promise.all([
        FarmActivity.find(
          { ...base, status: "PLANNED", scheduledDate: { $gte: today } },
          safe,
        )
          .sort({ scheduledDate: 1, _id: 1 })
          .limit(3)
          .lean(),
        FarmActivity.find(
          { ...base, status: "PLANNED", scheduledDate: { $lt: today } },
          safe,
        )
          .sort({ scheduledDate: 1, _id: 1 })
          .limit(3)
          .lean(),
        FarmActivity.find({ ...base, status: "COMPLETED" }, safe)
          .sort({ completedDate: -1, _id: -1 })
          .limit(3)
          .lean(),
      ]);
      res.json({ upcoming, overdue, completed, masters });
      return;
    }
    if (
      q.page !== undefined &&
      (typeof q.page !== "string" || !/^[1-9]\d{0,4}$/.test(q.page))
    )
      invalidActivity();
    if (q.archived !== undefined && !["0", "1"].includes(q.archived as string))
      invalidActivity();
    const statuses = [...activityStatuses, "OVERDUE"];
    if (
      q.status !== undefined &&
      !statuses.includes(q.status as (typeof statuses)[number])
    )
      invalidActivity();
    const from = q.from === undefined ? undefined : activityDate(q.from);
    const to = q.to === undefined ? undefined : activityDate(q.to);
    if (from && to && from > to) invalidActivity();
    const cropFilter = q.crop
      ? await CropCycle.find({ owner, crop: text(q.crop, 50) }, "_id").distinct(
          "_id",
        )
      : undefined;
    const filter = {
      ...scope,
      archived: q.archived === "1",
      ...(cropFilter ? { cropCycleId: { $in: cropFilter } } : {}),
      ...(q.activityType ? { activityType: text(q.activityType, 50) } : {}),
      ...(q.status
        ? {
            status:
              q.status === "OVERDUE"
                ? ("PLANNED" as const)
                : (q.status as (typeof activityStatuses)[number]),
          }
        : {}),
      ...(from || to || q.status === "OVERDUE"
        ? {
            scheduledDate: {
              ...(from ? { $gte: from } : {}),
              ...(to ? { $lte: to } : {}),
              ...(q.status === "OVERDUE" ? { $lt: today } : {}),
            },
          }
        : {}),
    };
    const items = await FarmActivity.find(filter, safe)
      .sort({ scheduledDate: 1, _id: 1 })
      .skip((Number(q.page ?? 1) - 1) * 20)
      .limit(21)
      .lean();
    const farms = await Farm.find({ userId: owner }, "name status")
      .sort({ name: 1 })
      .lean();
    const parcels = await LandParcel.find(
      { farmId: { $in: farms.map((f) => f._id) } },
      "farmId name status",
    )
      .sort({ name: 1 })
      .lean();
    const cycles = await CropCycle.find(
      { owner },
      "farmId parcelId crop sowingDate status archived",
    )
      .sort({ sowingDate: -1 })
      .lean();
    const crops = await CropMaster.find({}, "_id en hi").lean();
    res.json({
      items: items
        .slice(0, 20)
        .map((a) => ({
          ...a,
          overdue: a.status === "PLANNED" && a.scheduledDate < today,
        })),
      more: items.length > 20,
      masters,
      farms,
      parcels,
      cycles,
      crops,
    });
  });
  router.get("/:activity", async (req, res) => {
    const item = await FarmActivity.findOne(
      { _id: id(req.params.activity), owner: req.identity!.id },
      safe,
    ).lean();
    if (!item) throw new AppError("FARM_NOT_FOUND");
    res.json({
      ...item,
      overdue: item.status === "PLANNED" && item.scheduledDate < indiaToday(),
    });
  });
  router.get("/:activity/photos", async (req, res) => {
    const item = await FarmActivity.findOne({
      _id: id(req.params.activity),
      owner: req.identity!.id,
    })
      .select("+photos")
      .lean();
    if (!item) throw new AppError("FARM_NOT_FOUND");
    res.json({
      photos: item.photos.map(
        (p) => "data:image/jpeg;base64," + p.toString("base64"),
      ),
    });
  });
  for (const action of ["create", "edit", "archive"] as const) {
    router[action === "edit" ? "put" : "post"](
      action === "create"
        ? "/"
        : action === "edit"
          ? "/:activity"
          : "/:activity/archive",
      async (req, res) => {
        const owner = req.identity!.id;
        const parsed =
          action === "archive"
            ? null
            : await parseActivity(req.body, action === "edit");
        const expected = parsed
          ? parsed.version
          : version(fields(req.body, ["version"]).version);
        const result = await transaction(owner, async (s) => {
          const existing =
            action === "create"
              ? null
              : await FarmActivity.findOne({
                  _id: id(
                    "activity" in req.params ? req.params.activity : null,
                  ),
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
            (await FarmActivity.exists({
              owner,
              requestId: parsed?.requestId,
            }).session(s))
          )
            throw new AppError("FARM_CONFLICT");
          const parcel = await LandParcel.findOne({
            _id: existing?.parcelId ?? parsed?.parcelId,
            farmId: existing?.farmId ?? parsed?.farmId,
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
          const row =
            existing ??
            new FarmActivity({
              owner,
              farmId: parcel.farmId,
              parcelId: parcel._id,
              requestId: parsed?.requestId,
            });
          if (!parsed) {
            if (row.status === "PLANNED") throw new AppError("FARM_CONFLICT");
            row.archived = true;
          } else {
            if (existing && existing.status !== "PLANNED")
              throw new AppError("FARM_CONFLICT");
            if (
              !(await ActivityType.exists({
                _id: parsed.data.activityType,
              }).session(s))
            )
              invalidActivity();
            if (
              parsed.data.cropCycleId &&
              !(await CropCycle.exists({
                _id: parsed.data.cropCycleId,
                owner,
                farmId: parcel.farmId,
                parcelId: parcel._id,
              }).session(s))
            )
              throw new AppError("FARM_NOT_FOUND");
            row.set(parsed.data);
            if (parsed.photos) {
              row.photos = parsed.photos;
              row.photoCount = parsed.photos.length;
            }
          }
          if (existing) row.version++;
          await row.save({ session: s });
          return { id: row.id, version: row.version };
        });
        res.status(action === "create" ? 201 : 200).json(result);
      },
    );
  }
}
