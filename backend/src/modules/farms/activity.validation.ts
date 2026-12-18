import { AppError } from "../../utils/errors.ts";
import { fields, id, text, version } from "./farm.validation.ts";
import { cleanCard } from "./records.validation.ts";
import { activityStatuses } from "./activity.model.ts";
export function invalidActivity(): never {
  throw new AppError("VALIDATION_FAILED");
}
export function activityDate(value: unknown): string {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    !Number.isFinite(Date.parse(value)) ||
    new Date(value).toISOString().slice(0, 10) !== value
  )
    invalidActivity();
  return value;
}
export const indiaToday = () =>
  new Date(Date.now() + 19800000).toISOString().slice(0, 10);
export async function parseActivity(input: unknown, edit: boolean) {
  const d = fields(input, [
    "activityType",
    "cropCycleId",
    "scheduledDate",
    "completedDate",
    "notes",
    "status",
    "photos",
    ...(edit ? ["version"] : ["requestId", "farmId", "parcelId"]),
  ]);
  const status =
    activityStatuses.find((s) => s === d.status) ?? invalidActivity();
  const scheduledDate = activityDate(d.scheduledDate);
  const completedDate =
    d.completedDate === undefined ? undefined : activityDate(d.completedDate);
  // Actual work can precede its planned date. Future completion is never valid.
  if (
    (status === "COMPLETED") !== !!completedDate ||
    (completedDate && completedDate > indiaToday()) ||
    (!edit && status === "CANCELLED")
  )
    invalidActivity();
  if (
    !edit &&
    (typeof d.requestId !== "string" ||
      !/^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i.test(
        d.requestId,
      ))
  )
    invalidActivity();
  let photos: Buffer[] | undefined;
  if (d.photos !== undefined) {
    if (!Array.isArray(d.photos) || d.photos.length > 3) invalidActivity();
    photos = [];
    for (const image of d.photos) {
      const clean = await cleanCard(image);
      if (!clean) invalidActivity();
      photos.push(clean);
    }
  }
  return {
    version: edit ? version(d.version) : undefined,
    requestId: edit ? undefined : (d.requestId as string),
    farmId: edit ? undefined : id(d.farmId),
    parcelId: edit ? undefined : id(d.parcelId),
    photos,
    data: {
      activityType: text(d.activityType, 50),
      cropCycleId: d.cropCycleId === undefined ? undefined : id(d.cropCycleId),
      scheduledDate,
      completedDate,
      notes: text(d.notes, 2000, true),
      status,
    },
  };
}
