import test from "node:test";
import assert from "node:assert/strict";
import { createWeatherService, OpenWeatherProvider, type WeatherData, type WeatherProvider } from "../src/modules/farms/weather.ts";

function data(): WeatherData {
  return {
    current: { at: "2026-12-19T10:00:00.000Z", temperatureC: 22, humidityPercent: 54, windSpeedMs: 2.1, description: "clear sky", precipitationMm: null },
    hourly: [{ at: "2026-12-19T11:00:00.000Z", temperatureC: 23, humidityPercent: 52, precipitationProbability: 10, precipitationMm: null, windSpeedMs: 2 }],
    daily: [{ date: "2026-12-19", minC: 16, maxC: 26, humidityPercent: 55, precipitationProbability: 5, precipitationMm: null, windSpeedMs: 2 }],
  };
}
const farm = { name: "North", village: "Sardhana", district: "Meerut", state: "UP", latitude: 28.1, longitude: 77.2 };

test("weather service coalesces identical farm reads, caches provider data and reports stale cache on outage", async () => {
  let now = Date.now();
  let calls = 0;
  let fail = false;
  const provider: WeatherProvider = {
    async geocode() { throw new Error("GPS should avoid geocoding"); },
    async forecast() { calls++; await new Promise((resolve) => setTimeout(resolve, 5)); if (fail) throw new Error("offline"); return data(); },
  };
  const get = createWeatherService(provider, () => now);
  const [a, b] = await Promise.all([get("a".repeat(24), farm), get("b".repeat(24), { ...farm, name: "South" })]);
  assert.equal(calls, 1);
  assert.equal(a.current.temperatureC, 22);
  assert.equal(a.location.accuracy, "FARM_COORDINATES");
  assert.equal(b.location.farmName, "South");
  assert.equal(b.source, "OpenWeather");
  now += 11 * 60_000;
  fail = true;
  const stale = await get("a".repeat(24), farm);
  assert.equal(stale.stale, true);
  assert.equal(stale.current.temperatureC, 22);
});

test("weather service geocodes registered address and labels its broader accuracy", async () => {
  let query = "";
  const provider: WeatherProvider = {
    async geocode(value) { query = value; return { latitude: 26.8, longitude: 80.9, label: "Meerut" }; },
    async forecast() { return data(); },
  };
  const result = await createWeatherService(provider)("c".repeat(24), { name: "Village", village: "Sardhana", district: "Meerut", state: "UP" });
  assert.equal(query, "Sardhana,Meerut,UP,IN");
  assert.equal(result.location.accuracy, "DISTRICT");
  assert.equal(result.location.label, "Meerut");
});

test("OpenWeather v4 provider maps actual current, hourly and daily response fields", async () => {
  const urls: URL[] = [];
  const responses = [
    { data: [{ dt: 1797674400, temp: 21, humidity: 60, wind_speed: 3, weather: [{ description: "हल्के बादल" }], rain: { "1h": 0.4 } }] },
    { data: [{ dt: 1797678000, temp: 22, humidity: 58, wind_speed: 2, pop: 0.25, rain: { "1h": 1.2 } }] },
    { data: [{ dt: 1797681600, temp: { min: 16, max: 27 }, humidity: 55, wind_speed: 2.5, pop: 0.4, rain: 2.1 }] },
  ];
  const provider = new OpenWeatherProvider("server-side-test-key", async (input) => {
    urls.push(new URL(String(input)));
    return new Response(JSON.stringify(responses[urls.length - 1]), { status: 200 });
  });
  const forecast = await provider.forecast({ latitude: 28, longitude: 77, label: "Test", accuracy: "FARM_COORDINATES" }, "hi");
  assert.equal(urls.length, 3);
  assert.ok(urls.every((url) => url.searchParams.get("appid") === "server-side-test-key"));
  assert.ok(urls.every((url) => url.searchParams.get("lang") === "hi"));
  assert.equal(forecast.current.precipitationMm, 0.4);
  assert.equal(forecast.hourly[0]?.precipitationProbability, 25);
  assert.equal(forecast.daily[0]?.precipitationMm, 2.1);
  assert.equal(forecast.daily[0]?.date, new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(1797681600 * 1000)));
  assert.equal(forecast.current.description, "हल्के बादल");
});
