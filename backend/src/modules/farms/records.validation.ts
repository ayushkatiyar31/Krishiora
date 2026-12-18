import sharp from "sharp";
import { AppError } from "../../utils/errors.ts";
import { fields, text } from "./farm.validation.ts";

function invalid(): never {
  throw new AppError("VALIDATION_FAILED");
}
function number(value: unknown, max = Number.MAX_SAFE_INTEGER) {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < 0 ||
    value > max
  )
    invalid();
  return value;
}
const nutrients = [
  "organicCarbon",
  "nitrogen",
  "phosphorus",
  "potassium",
] as const;
export function soil(value: unknown) {
  const raw = fields(value, [
    "source",
    "soilType",
    "ph",
    "testDate",
    ...nutrients,
  ]);
  if (raw.source !== "LAB" && raw.source !== "FARMER") invalid();
  const data: Record<string, unknown> = { source: raw.source };
  if (raw.soilType !== undefined) data.soilType = text(raw.soilType);
  if (raw.ph !== undefined) data.ph = number(raw.ph, 14);
  if (raw.testDate !== undefined) {
    const date = text(raw.testDate, 10);
    if (
      !/^\d{4}-\d\d-\d\d$/.test(date) ||
      !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString().slice(0, 10) !== date ||
      date > new Date(Date.now() + 19800000).toISOString().slice(0, 10)
    )
      invalid();
    data.testDate = date;
  }
  for (const key of nutrients) {
    if (raw[key] === undefined) continue;
    const m = fields(raw[key], ["unit", "value"]);
    const allowed =
      key === "organicCarbon"
        ? ["%", "g/kg", "mg/kg"]
        : ["kg/ha", "mg/kg", "ppm"];
    if (typeof m.unit !== "string" || !allowed.includes(m.unit)) invalid();
    data[key] = {
      unit: m.unit,
      value: number(
        m.value,
        m.unit === "%"
          ? 100
          : m.unit === "g/kg"
            ? 1000
            : m.unit === "kg/ha"
              ? undefined
              : 1000000,
      ),
    };
  }
  return data;
}
export function irrigation(value: unknown) {
  const raw = fields(value, [
    "method",
    "waterSource",
    "availability",
    "frequency",
  ]);
  if (!Object.keys(raw).length) invalid();
  return Object.fromEntries(
    Object.entries(raw).map(([key, v]) => [key, text(v)]),
  );
}
export async function cleanCard(value: unknown) {
  const bad = new AppError("INVALID_SOIL_CARD");
  if (typeof value !== "string" || value.length > 2800000) throw bad;
  const match = /^data:image\/(jpeg|png);base64,([A-Za-z0-9+/]+={0,2})$/.exec(
    value,
  );
  if (!match) throw bad;
  const bytes = Buffer.from(match[2]!, "base64");
  if (bytes.length > 2097152 || bytes.toString("base64") !== match[2])
    throw bad;
  try {
    const jpeg = match[1] === "jpeg";
    if (
      jpeg
        ? !bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255])) ||
          !bytes.subarray(-2).equals(Buffer.from([255, 217]))
        : !bytes
            .subarray(0, 8)
            .equals(Buffer.from("89504e470d0a1a0a", "hex")) ||
          !bytes
            .subarray(-12)
            .equals(Buffer.from("0000000049454e44ae426082", "hex"))
    )
      throw bad;
    const input = sharp(bytes, {
      limitInputPixels: 16000000,
      failOn: "warning",
    });
    const info = await input.metadata();
    if (info.format !== match[1] || (info.pages ?? 1) !== 1) throw bad;
    const card = await input
      .rotate()
      .resize({
        width: 2400,
        height: 2400,
        fit: "inside",
        withoutEnlargement: true,
      })
      .flatten({ background: "white" })
      .jpeg({ quality: 88 })
      .toBuffer();
    if (card.length > 2097152) throw bad;
    return card;
  } catch {
    throw bad;
  }
}
