export function readSimulationConfig(env: NodeJS.ProcessEnv) {
  const flag = env.TWIN_SIMULATIONS_ENABLED ?? "false";
  if (flag !== "true" && flag !== "false") throw Error("Invalid TWIN_SIMULATIONS_ENABLED");
  // No reviewed agronomic model exists in this release. Environment flags cannot bypass the production gate.
  if (env.NODE_ENV === "production" && flag === "true") throw Error("Unvalidated Twin simulations cannot run in production");
  function integer(name: string, fallback: number, min: number, max: number) {
    const v = env[name] ?? String(fallback);
    if (!/^\d+$/.test(v) || Number(v) < min || Number(v) > max) throw Error(`Invalid ${name}`);
    return Number(v);
  }
  return { enabled: flag === "true", maxDays: integer("TWIN_SIMULATION_MAX_DAYS", 7, 1, 7), requestsPerHour: integer("TWIN_SIMULATION_REQUESTS_PER_HOUR", 10, 1, 30), maxHistory: integer("TWIN_SIMULATION_MAX_HISTORY", 50, 1, 100), retentionDays: integer("TWIN_SIMULATION_RETENTION_DAYS", 7, 1, 30) };
}
export type SimulationConfig = ReturnType<typeof readSimulationConfig>;
