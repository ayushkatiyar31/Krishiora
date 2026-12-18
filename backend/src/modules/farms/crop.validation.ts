import { AppError } from "../../utils/errors.ts";
import { fields, id, text, version } from "./farm.validation.ts";
import { seasons, statuses, yields } from "./crop.model.ts";
import { units } from "./farm.model.ts";

export function invalid(): never {
  throw new AppError("INVALID_CYCLE");
}
export function choice<T extends string>(
  value: unknown,
  options: readonly T[],
): T {
  return options.find((x) => x === value) ?? invalid();
}
function date(v: unknown) {
  if (
    typeof v !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(v) ||
    !Number.isFinite(Date.parse(v)) ||
    new Date(v).toISOString().slice(0, 10) !== v
  )
    invalid();
  return v;
}
const transitions: Record<string, string[]> = {
  PLANNED: ["PLANNED", "SOWN", "CANCELLED"],
  SOWN: ["SOWN", "GROWING", "HARVESTED", "FAILED"],
  GROWING: ["GROWING", "HARVESTED", "FAILED"],
};
export function parseCycle(input: unknown, edit: boolean) {
  const d = fields(input, [
    "crop",
    "variety",
    "season",
    "area",
    "unit",
    "status",
    "sowingDate",
    "expectedHarvest",
    "actualHarvest",
    "actualYield",
    "yieldUnit",
    "failureDate",
    ...(edit ? ["version"] : ["parcelId", "requestId"]),
  ]);
  const status = choice(d.status, statuses);
  const today = new Date(Date.now() + 19800000).toISOString().slice(0, 10);
  const sowingDate = date(d.sowingDate);
  const expectedHarvest =
    d.expectedHarvest === undefined ? undefined : date(d.expectedHarvest);
  const actualHarvest =
    d.actualHarvest === undefined ? undefined : date(d.actualHarvest);
  const failureDate =
    d.failureDate === undefined ? undefined : date(d.failureDate);
  if (
    (expectedHarvest && expectedHarvest < sowingDate) ||
    (!["PLANNED", "CANCELLED"].includes(status) && sowingDate > today) ||
    (status === "HARVESTED") !== !!actualHarvest ||
    (status === "FAILED") !== !!failureDate ||
    (!expectedHarvest && !actualHarvest && !failureDate) ||
    (!edit && status === "CANCELLED")
  )
    invalid();
  const end = actualHarvest ?? failureDate;
  if (end && (end < sowingDate || end > today)) invalid();
  const actualYield = d.actualYield;
  const yieldUnit =
    d.yieldUnit === undefined ? undefined : choice(d.yieldUnit, yields);
  if (
    (actualYield !== undefined) !== !!yieldUnit ||
    (actualYield !== undefined &&
      (!actualHarvest ||
        typeof actualYield !== "number" ||
        !Number.isFinite(actualYield) ||
        actualYield < 0 ||
        actualYield > Number.MAX_SAFE_INTEGER))
  )
    invalid();
  if (
    typeof d.area !== "number" ||
    !Number.isFinite(d.area) ||
    d.area < 0.000001 ||
    d.area > 1000000
  )
    invalid();
  if (
    !edit &&
    (typeof d.requestId !== "string" ||
      !/^([a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12})$/.test(
        d.requestId,
      ))
  )
    invalid();
  return {
    parcelId: edit ? undefined : id(d.parcelId),
    requestId: d.requestId as string | undefined,
    version: edit ? version(d.version) : undefined,
    data: {
      crop: text(d.crop, 60),
      variety: text(d.variety, 100, true),
      season: choice(d.season, seasons),
      area: d.area,
      unit: choice(d.unit, units),
      status,
      sowingDate,
      expectedHarvest,
      actualHarvest,
      actualYield,
      yieldUnit,
      failureDate,
    },
  };
}
type Interval = {
  sowingDate: string;
  expectedHarvest?: string | null;
  actualHarvest?: string | null;
  failureDate?: string | null;
  area: number;
  unit: string;
};
export function checkTransition(previous: string, next: string) {
  if (!transitions[previous]?.includes(next))
    throw new AppError("CYCLE_TRANSITION");
}
export function fits(rows: Interval[], parcel: { area: number; unit: string }) {
  // Closed intervals. Add starts before removing crops ending on the same day.
  const events: [string, number][] = [];
  for (const r of rows) {
    const end = r.actualHarvest ?? r.failureDate ?? r.expectedHarvest;
    if (!end || r.unit !== parcel.unit) throw new AppError("CROP_AREA");
    events.push([r.sowingDate, r.area], [end, -r.area]);
  }
  events.sort(([a, x], [b, y]) => (a === b ? y - x : a < b ? -1 : 1));
  let used = 0;
  for (const [, delta] of events) {
    used += delta;
    if (used > parcel.area + Number.EPSILON * Math.max(1, used) * 8)
      throw new AppError("CROP_AREA");
  }
}
