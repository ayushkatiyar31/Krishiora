export function readMarketForecastConfig(env: NodeJS.ProcessEnv) {
  const flag = env.MARKET_FORECASTS_ENABLED ?? "false";
  if (!["true", "false"].includes(flag)) throw Error("Invalid MARKET_FORECASTS_ENABLED");
  if (env.NODE_ENV === "production" && flag === "true") throw Error("Unvalidated market forecasts cannot run in production");
  return { enabled: flag === "true", production: env.NODE_ENV === "production" };
}
export type MarketForecastConfig = ReturnType<typeof readMarketForecastConfig>;
