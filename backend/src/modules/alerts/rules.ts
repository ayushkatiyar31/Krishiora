import { createHash } from "node:crypto";
import type { WeatherResponse } from "../farms/weather.ts";
import type { ProviderPrice } from "../markets/provider.ts";

export type AlertSeverity = "INFO" | "WARNING" | "URGENT";
export type AlertCategory = "WEATHER" | "MARKET";
export type AlertRuleConfig = {
  heavyRainMm: number; heavyRainUrgentMm: number; rainProbabilityPercent: number;
  highWindMs: number; urgentWindMs: number; highTemperatureC: number; extremeTemperatureC: number;
  lowTemperatureC: number; extremeLowTemperatureC: number; priceChangePercent: number;
  marketDifferencePercent: number; marketFreshHours: number; requestsPerHour: number;
};
export type AlertCandidate = {
  dedupeKey: string; farmId: string; cropCodes: string[]; relatedActivityIds: string[];
  category: AlertCategory; severity: AlertSeverity; ruleCode: string;
  data: Record<string, string | number | string[]>; source: string; observedAt: Date; expiresAt: Date;
};
export type AlertFarm = { id: string; name: string; state: string; district: string };

export const defaultAlertConfig: AlertRuleConfig = {
  heavyRainMm: 50, heavyRainUrgentMm: 100, rainProbabilityPercent: 70,
  highWindMs: 15, urgentWindMs: 20, highTemperatureC: 40, extremeTemperatureC: 45,
  lowTemperatureC: 5, extremeLowTemperatureC: 0, priceChangePercent: 15,
  marketDifferencePercent: 20, marketFreshHours: 24, requestsPerHour: 60,
};

export function readAlertConfig(env: NodeJS.ProcessEnv): AlertRuleConfig {
  const value = (key: string, fallback: number, max: number, min = 0) => {
    const raw = env[key];
    const n = raw === undefined ? fallback : Number(raw);
    if (!Number.isFinite(n) || n < min || n > max) throw new Error(`Invalid ${key}`);
    return n;
  };
  const config: AlertRuleConfig = {
    heavyRainMm: value("ALERT_HEAVY_RAIN_MM", 50, 1000, 1),
    heavyRainUrgentMm: value("ALERT_HEAVY_RAIN_URGENT_MM", 100, 2000, 2),
    rainProbabilityPercent: value("ALERT_RAIN_PROBABILITY_PERCENT", 70, 100, 1),
    highWindMs: value("ALERT_HIGH_WIND_MS", 15, 200, 1),
    urgentWindMs: value("ALERT_URGENT_WIND_MS", 20, 250, 2),
    highTemperatureC: value("ALERT_HIGH_TEMPERATURE_C", 40, 80, -50),
    extremeTemperatureC: value("ALERT_EXTREME_TEMPERATURE_C", 45, 90, -49),
    lowTemperatureC: value("ALERT_LOW_TEMPERATURE_C", 5, 40, -90),
    extremeLowTemperatureC: value("ALERT_EXTREME_LOW_TEMPERATURE_C", 0, 35, -100),
    priceChangePercent: value("ALERT_PRICE_CHANGE_PERCENT", 15, 500, 1),
    marketDifferencePercent: value("ALERT_MARKET_DIFFERENCE_PERCENT", 20, 500, 1),
    marketFreshHours: value("ALERT_MARKET_FRESH_HOURS", 24, 168, 1),
    requestsPerHour: value("ALERT_REQUESTS_PER_HOUR", 60, 600, 1),
  };
  if (config.heavyRainUrgentMm <= config.heavyRainMm || config.urgentWindMs <= config.highWindMs || config.extremeLowTemperatureC >= config.lowTemperatureC || config.lowTemperatureC >= config.highTemperatureC || config.highTemperatureC >= config.extremeTemperatureC || !Number.isInteger(config.requestsPerHour))
    throw new Error("Alert escalation thresholds must be stricter than warning thresholds");
  return config;
}

const hash = (value: string) => createHash("sha256").update(value).digest("hex");
const indiaDate = (value: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(value);
const cropText = (text: string) => text.toLocaleLowerCase().normalize("NFC").replace(/[^\p{L}\p{N}]/gu, "");
export function cropMatch(text: string, names: string[]) {
  const subject = cropText(text);
  return names.some((name) => { const key = cropText(name); return key.length > 2 && (subject.includes(key) || key.includes(subject)); });
}

export function weatherCandidates(input: {
  ownerId: string; farm: AlertFarm; forecast: WeatherResponse; cropCodes: string[];
  cropNames: string[]; activityIdsByDate: Map<string, string[]>; config: AlertRuleConfig; now?: Date;
}): AlertCandidate[] {
  const { farm, forecast, config } = input;
  const now = input.now ?? new Date();
  if (forecast.stale || !Number.isFinite(Date.parse(forecast.fetchedAt)) || Date.parse(forecast.fetchedAt) > now.getTime() + 60_000 || now.getTime() - Date.parse(forecast.fetchedAt) > 30 * 60_000) return [];
  const results: AlertCandidate[] = [];
  for (const day of forecast.daily) {
    const date = day.date;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(`${date}T00:00:00.000Z`)) || new Date(`${date}T00:00:00.000Z`).toISOString().slice(0, 10) !== date || date < indiaDate(now)) continue;
    const expiresAt = new Date(Math.min(Date.parse(`${date}T18:29:59.999Z`), now.getTime() + 8 * 86400000));
    const relatedActivityIds = input.activityIdsByDate.get(date) ?? [];
    const push = (ruleCode: string, severity: AlertSeverity, value: number, unit: string) => {
      const dedupeKey = hash([input.ownerId, farm.id, ruleCode, date, ...input.cropCodes.slice().sort()].join("|"));
      results.push({ dedupeKey, farmId: farm.id, cropCodes: input.cropCodes, relatedActivityIds, category: "WEATHER", severity, ruleCode,
        data: { farmName: farm.name, date, value, unit, activities: relatedActivityIds.length }, source: forecast.source, observedAt: new Date(forecast.fetchedAt), expiresAt });
    };
    if (day.precipitationMm !== null && Number.isFinite(day.precipitationMm) && day.precipitationMm >= 0 && day.precipitationProbability !== null && Number.isFinite(day.precipitationProbability) && day.precipitationProbability >= config.rainProbabilityPercent && day.precipitationProbability <= 100 && day.precipitationMm >= config.heavyRainMm)
      push("HEAVY_RAIN", day.precipitationMm >= config.heavyRainUrgentMm ? "URGENT" : "WARNING", day.precipitationMm, "mm");
    if (Number.isFinite(day.windSpeedMs) && day.windSpeedMs >= 0 && day.windSpeedMs >= config.highWindMs)
      push("HIGH_WIND", day.windSpeedMs >= config.urgentWindMs ? "URGENT" : "WARNING", day.windSpeedMs, "m/s");
    if (Number.isFinite(day.maxC) && day.maxC >= config.highTemperatureC)
      push("HIGH_TEMPERATURE", day.maxC >= config.extremeTemperatureC ? "URGENT" : "WARNING", day.maxC, "C");
    if (Number.isFinite(day.minC) && day.minC <= config.lowTemperatureC)
      push("LOW_TEMPERATURE", day.minC <= config.extremeLowTemperatureC ? "URGENT" : "WARNING", day.minC, "C");
  }
  return results;
}

export type ComparablePrice = ProviderPrice & { _id: string; ingestedAt: Date };
function fresh(record: ComparablePrice, now: Date, freshMs: number) {
  return reportWithin(record, now, 2) && now.getTime() - record.ingestedAt.getTime() >= 0 && now.getTime() - record.ingestedAt.getTime() <= freshMs;
}
function reportWithin(record: ComparablePrice, now: Date, days: number) {
  const report = Date.parse(`${record.reportingDate}T00:00:00.000Z`);
  const today = Date.parse(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(now) + "T00:00:00.000Z");
  const ageDays = Math.floor((today - report) / 86400000);
  return ageDays >= 0 && ageDays <= days;
}
function sameCrop(record: ComparablePrice, names: string[]) { return cropMatch(`${record.commodity} ${record.variety}`, names); }
function priceCandidate(input: { ownerId: string; farm: AlertFarm; records: ComparablePrice[]; cropCodes: string[]; cropNames: string[]; config: AlertRuleConfig; now?: Date }): AlertCandidate[] {
  const now = input.now ?? new Date();
  const freshMs = input.config.marketFreshHours * 3600000;
  const usable = input.records.filter((record) => record.unit === "INR/QUINTAL" && reportWithin(record, now, 14) && sameCrop(record, input.cropNames));
  const candidates: AlertCandidate[] = [];
  const groupKey = (r: ComparablePrice) => [r.commodity.toLocaleLowerCase(), r.variety.toLocaleLowerCase(), r.grade ?? "", r.unit, r.mandi.toLocaleLowerCase()].join("|");
  const expiry = (day: string) => new Date(Date.parse(`${day}T18:29:59.999Z`) + 86400000);
  const add = (ruleCode: string, severity: AlertSeverity, current: ComparablePrice, before: ComparablePrice, change: number, otherMandi?: ComparablePrice) => {
    const identity = [input.ownerId, input.farm.id, ruleCode, current._id, before._id, otherMandi?._id ?? ""].join("|");
    candidates.push({ dedupeKey: hash(identity), farmId: input.farm.id, cropCodes: input.cropCodes, relatedActivityIds: [], category: "MARKET", severity, ruleCode,
      data: { commodity: current.commodity, variety: current.variety, mandi: current.mandi, reportingDate: current.reportingDate, currentPrice: current.modalPrice, previousPrice: before.modalPrice, changePercent: Number(Math.abs(change).toFixed(1)), ...(otherMandi ? { otherMandi: otherMandi.mandi, otherPrice: otherMandi.modalPrice } : {}) },
      source: current.source, observedAt: current.ingestedAt, expiresAt: expiry(current.reportingDate) });
  };
  const groups = new Map<string, ComparablePrice[]>();
  for (const record of usable) { const key = groupKey(record); const rows = groups.get(key) ?? []; rows.push(record); groups.set(key, rows); }
  for (const rows of groups.values()) {
    const byDate = [...new Map(rows.sort((a, b) => b.reportingDate.localeCompare(a.reportingDate) || b.ingestedAt.getTime() - a.ingestedAt.getTime()).map((row) => [row.reportingDate, row])).values()];
    const current = byDate[0], before = byDate.find((row) => row.reportingDate < current!.reportingDate);
    if (!current || !before || !fresh(current, now, freshMs) || current.modalPrice <= 0 || before.modalPrice <= 0 || current.reportingDate <= before.reportingDate) continue;
    const change = (current.modalPrice - before.modalPrice) / before.modalPrice * 100;
    if (Math.abs(change) >= input.config.priceChangePercent) add(change > 0 ? "PRICE_INCREASE" : "PRICE_DECREASE", "INFO", current, before, change);
  }
  const comparable = new Map<string, ComparablePrice[]>();
  for (const record of usable.filter((row) => fresh(row, now, freshMs))) {
    const key = [record.commodity.toLocaleLowerCase(), record.variety.toLocaleLowerCase(), record.grade ?? "", record.unit, record.reportingDate].join("|");
    const rows = comparable.get(key) ?? []; rows.push(record); comparable.set(key, rows);
  }
  for (const rows of comparable.values()) {
    const markets = [...new Map(rows.map((row) => [row.mandi.toLocaleLowerCase(), row])).values()];
    for (let i = 0; i < markets.length; i++) for (let j = i + 1; j < markets.length; j++) {
      const a = markets[i]!, b = markets[j]!;
      const divisor = Math.min(a.modalPrice, b.modalPrice);
      if (divisor <= 0) continue;
      const change = Math.abs(a.modalPrice - b.modalPrice) / divisor * 100;
      if (change >= input.config.marketDifferencePercent) add("MARKET_DIFFERENCE", "INFO", a, b, change, b);
    }
  }
  return candidates;
}

export function marketCandidates(input: Parameters<typeof priceCandidate>[0]) { return priceCandidate(input); }
