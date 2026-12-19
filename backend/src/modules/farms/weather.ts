import { AppError, databaseError } from "../../utils/errors.ts";
import { Farm } from "./farm.model.ts";
import { cacheKeys, type RedisJsonCache } from "../../config/redis.ts";
import type { RedisCircuitBreakers } from "../../config/circuit-breaker.ts";
import { createHash } from "node:crypto";

export type WeatherLocation = { latitude: number; longitude: number; label: string; accuracy: "FARM_COORDINATES" | "DISTRICT" };
export type WeatherData = {
  current: { at: string; temperatureC: number; humidityPercent: number; windSpeedMs: number; description: string | null; precipitationMm: number | null };
  hourly: { at: string; temperatureC: number; humidityPercent: number; precipitationProbability: number | null; precipitationMm: number | null; windSpeedMs: number }[];
  daily: { date: string; minC: number; maxC: number; humidityPercent: number; precipitationProbability: number | null; precipitationMm: number | null; windSpeedMs: number }[];
};
export type WeatherResponse = WeatherData & {
  location: { farmId: string; farmName: string; label: string; accuracy: WeatherLocation["accuracy"] };
  source: string; fetchedAt: string; freshUntil: string; stale: boolean;
};
export interface WeatherProvider {
  geocode(query: string): Promise<{ latitude: number; longitude: number; label: string } | null>;
  forecast(location: WeatherLocation, language: "hi" | "en"): Promise<WeatherData>;
}
type Entry = { value: WeatherResponse; expires: number };
const cache = new Map<string, Entry>();
const pending = new Map<string, Promise<WeatherResponse>>();
const geocodes = new Map<string, { value: { latitude: number; longitude: number; label: string }; expires: number }>();
const pendingGeocodes = new Map<string, Promise<{ latitude: number; longitude: number; label: string } | null>>();
const TTL = 10 * 60_000;
const finite = (v: unknown): number | null => typeof v === "number" && Number.isFinite(v) ? v : null;
const indiaDate = (date: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);

export class OpenWeatherProvider implements WeatherProvider {
  private readonly apiKey: string;
  private readonly fetcher: typeof fetch;
  constructor(apiKey: string, fetcher: typeof fetch = fetch) {
    this.apiKey = apiKey;
    this.fetcher = fetcher;
  }
  private async request(path: string, params: Record<string, string>) {
    const url = new URL(`https://api.openweathermap.org/${path}`);
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
    url.searchParams.set("appid", this.apiKey);
    const response = await this.fetcher(url, { signal: AbortSignal.timeout(7000), headers: { accept: "application/json" } });
    if (!response.ok) throw new AppError("WEATHER_UNAVAILABLE");
    return await response.json() as { data?: Record<string, unknown>[]; lat?: number; lon?: number; name?: string };
  }
  async geocode(query: string) {
    const url = new URL("https://api.openweathermap.org/geo/1.0/direct");
    url.searchParams.set("q", query);
    url.searchParams.set("limit", "1");
    url.searchParams.set("appid", this.apiKey);
    const response = await this.fetcher(url, { signal: AbortSignal.timeout(7000), headers: { accept: "application/json" } });
    if (!response.ok) throw new AppError("WEATHER_UNAVAILABLE");
    const result = await response.json() as { lat?: number; lon?: number; name?: string }[];
    const item = result[0];
    return item && finite(item.lat) !== null && finite(item.lon) !== null
      ? { latitude: item.lat!, longitude: item.lon!, label: item.name ?? query }
      : null;
  }
  async forecast(location: WeatherLocation, language: "hi" | "en"): Promise<WeatherData> {
    const params = { lat: String(location.latitude), lon: String(location.longitude), units: "metric", lang: language };
    const [currentPayload, hourlyPayload, dailyPayload] = await Promise.all([
      this.request("data/4.0/onecall/current", params),
      this.request("data/4.0/onecall/timeline/1h", params),
      this.request("data/4.0/onecall/timeline/1day", params),
    ]);
    const current = currentPayload.data?.[0];
    if (!current) throw new AppError("WEATHER_UNAVAILABLE");
    const firstWeather = Array.isArray(current.weather) ? current.weather[0] as Record<string, unknown> | undefined : undefined;
    const dt = finite(current.dt), temperature = finite(current.temp), humidity = finite(current.humidity), wind = finite(current.wind_speed);
    if (dt === null || temperature === null || humidity === null || wind === null) throw new AppError("WEATHER_UNAVAILABLE");
    const hourly = (hourlyPayload.data ?? []).slice(0, 20).flatMap((row) => {
      const stamp = finite(row.dt), temp = finite(row.temp), hum = finite(row.humidity), speed = finite(row.wind_speed);
      if (stamp === null || temp === null || hum === null || speed === null) return [];
      const rain = row.rain as Record<string, unknown> | undefined;
      const pop = finite(row.pop);
      return [{ at: new Date(stamp * 1000).toISOString(), temperatureC: temp, humidityPercent: hum, precipitationProbability: pop === null ? null : Math.round(pop * 100), precipitationMm: finite(rain?.["1h"]), windSpeedMs: speed }];
    });
    const daily = (dailyPayload.data ?? []).slice(0, 7).flatMap((row) => {
      const stamp = finite(row.dt), hum = finite(row.humidity), speed = finite(row.wind_speed), temp = row.temp as Record<string, unknown> | undefined;
      const min = finite(temp?.min), max = finite(temp?.max);
      if (stamp === null || hum === null || speed === null || min === null || max === null) return [];
      const pop = finite(row.pop);
      return [{ date: indiaDate(new Date(stamp * 1000)), minC: min, maxC: max, humidityPercent: hum, precipitationProbability: pop === null ? null : Math.round(pop * 100), precipitationMm: finite(row.rain), windSpeedMs: speed }];
    });
    if (!hourly.length || !daily.length) throw new AppError("WEATHER_UNAVAILABLE");
    const rain = current.rain as Record<string, unknown> | undefined;
    return { current: { at: new Date(dt * 1000).toISOString(), temperatureC: temperature, humidityPercent: humidity, windSpeedMs: wind, description: typeof firstWeather?.description === "string" ? firstWeather.description : null, precipitationMm: finite(rain?.["1h"]) }, hourly, daily };
  }
}

export function createWeatherService(provider: WeatherProvider, now = () => Date.now(), sharedCache?: RedisJsonCache, breakers?: RedisCircuitBreakers) {
  return async (farmId: string, farm: { name: string; village: string; district: string; state: string; latitude?: number | null; longitude?: number | null }, language: "hi" | "en" = "hi") => {
    let location: WeatherLocation;
    if (typeof farm.latitude === "number" && typeof farm.longitude === "number") {
      location = { latitude: farm.latitude, longitude: farm.longitude, label: `${farm.village}, ${farm.district}`, accuracy: "FARM_COORDINATES" };
    } else {
      const query = `${farm.village},${farm.district},${farm.state},IN`;
      const geocodeKey = cacheKeys.geocode(createHash("sha256").update(query).digest("hex"));
      const cached = sharedCache ? await sharedCache.get<{ latitude: number; longitude: number; label: string } | null>(geocodeKey) : undefined;
      const local = geocodes.get(query);
      let found = cached ?? (local && local.expires > now() ? local.value : undefined);
      if (!found) {
        const load = () => breakers ? breakers.run("weather", () => provider.geocode(query)) : provider.geocode(query);
        if (sharedCache) found = (await sharedCache.getOrLoad(geocodeKey, 86400, load)) ?? undefined;
        else {
          let request = pendingGeocodes.get(query);
          if (!request) {
            request = load().finally(() => pendingGeocodes.delete(query));
            pendingGeocodes.set(query, request);
          }
          found = (await request) ?? undefined;
        }
      }
      if (!found) throw new AppError("WEATHER_LOCATION_UNAVAILABLE");
      if (sharedCache && !cached && found) await sharedCache.set(geocodeKey, found, 86400);
      if (!local || local.expires <= now()) {
        if (geocodes.size >= 500) geocodes.delete(geocodes.keys().next().value!);
        geocodes.set(query, { value: found, expires: now() + 24 * 60 * 60_000 });
      }
      location = { ...found, accuracy: "DISTRICT" };
    }
    const key = `${language}:${location.latitude.toFixed(3)},${location.longitude.toFixed(3)}`;
    const sharedKey = cacheKeys.weather(key);
    const sharedExisting = sharedCache ? await sharedCache.get<WeatherResponse>(sharedKey) : undefined;
    const existing = cache.get(key);
    const decorate = (value: WeatherResponse) => ({ ...value, location: { ...value.location, farmId, farmName: farm.name } });
    if (sharedExisting) return decorate(sharedExisting);
    if (existing && existing.expires > now()) return decorate(existing.value);
    const inflight = pending.get(key);
    if (inflight) return decorate(await inflight);
    const load = async () => {
      const data = await (breakers ? breakers.run("weather", () => provider.forecast(location, language)) : provider.forecast(location, language));
      const fetched = now();
      const value: WeatherResponse = { ...data, location: { farmId, farmName: farm.name, label: location.label, accuracy: location.accuracy }, source: "OpenWeather", fetchedAt: new Date(fetched).toISOString(), freshUntil: new Date(fetched + TTL).toISOString(), stale: false };
      if (cache.size >= 500 && !cache.has(key)) cache.delete(cache.keys().next().value!);
      cache.set(key, { value, expires: fetched + TTL });
      const sharedValue = { ...value, location: { ...value.location, farmId: "", farmName: "" } };
      if (sharedCache) await sharedCache.set(sharedKey, sharedValue, 600);
      if (sharedCache) await sharedCache.set(`${sharedKey}:stale`, sharedValue, 3600);
      return value;
    };
    const task = (sharedCache ? sharedCache.getOrLoad(sharedKey, 600, load) : load()).catch(async (error: unknown) => {
      const stale = sharedCache ? await sharedCache.get<WeatherResponse>(`${sharedKey}:stale`) : existing?.value;
      if (stale) return { ...stale, location: { ...stale.location, farmId, farmName: farm.name }, stale: true };
      throw error instanceof AppError ? error : new AppError("WEATHER_UNAVAILABLE");
    }).finally(() => pending.delete(key));
    pending.set(key, task);
    return task;
  };
}

export async function farmWeather(userId: string, farmId: string, language: "hi" | "en", injected?: WeatherProvider, sharedCache?: RedisJsonCache, breakers?: RedisCircuitBreakers) {
  let farm: { name: string; village: string; district: string; state: string; latitude?: number | null; longitude?: number | null } | null;
  try {
    farm = await Farm.findOne({ _id: farmId, userId, status: "ACTIVE" }, "name village district state latitude longitude").lean();
  } catch (error) { throw databaseError(error); }
  if (!farm) throw new AppError("FARM_NOT_FOUND");
  try {
    if (injected) return await createWeatherService(injected, undefined, sharedCache, breakers)(farmId, farm, language);
    const key = process.env.OPENWEATHER_API_KEY;
    if (!key || !/^[A-Za-z0-9_-]{20,128}$/.test(key)) throw new AppError("WEATHER_PROVIDER_UNAVAILABLE");
    return await createWeatherService(new OpenWeatherProvider(key), undefined, sharedCache, breakers)(farmId, farm, language);
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError("WEATHER_UNAVAILABLE");
  }
}
