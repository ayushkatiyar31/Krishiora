export const datasetVersion = "twin-controlled-evaluation-1";
export const fixtureTime = "2026-12-26T08:00:00.000Z";
export const conditionCases = [
  { id: "missing-records", expected: "GROWTH_UNKNOWN" },
  { id: "reported-growth", expected: "GROWTH_RECORDED" },
  { id: "conflicting-stage-date", expected: "GROWTH_OUTSIDE_CYCLE" },
  { id: "soil-stale", expected: "SOIL_RECORDED" },
  { id: "soil-disagreement-and-units", expected: "SOIL_INCOMPLETE" },
  { id: "soil-unknown-date", expected: "SOIL_MISSING" },
  { id: "irrigation-planned-only", expected: "IRRIGATION_MISSING" },
  { id: "irrigation-completed", expected: "IRRIGATION_RECORDED" },
  { id: "fresh-provider-weather", expected: "WEATHER_THRESHOLD" },
  { id: "stale-provider-weather", expected: "WEATHER_MISSING" },
  { id: "future-observation", expected: "WEATHER_MISSING" },
  { id: "changed-sources", expected: "WEATHER_MISSING" },
  { id: "failed-cycle-exposure", expected: "GROWTH_UNKNOWN" },
  { id: "conflicting-image-observations", expected: "HEALTH_RECORDED" },
] as const;
export const simulationCases = ["closed-water-balance", "zero-water", "rainfall-loss", "missing-coefficients", "missing-temperature-response", "negative-response-domain", "regional-area", "stale-forecast", "yield-independent"] as const;
export const fieldValidationManifest = {
  version: "twin-field-review-1", state: "NO_REVIEWED_FIELD_DATA", releaseApproved: false, cases: [],
  required: ["farmer consent and documented provenance", "independent agronomist review", "dated measured soil/water/crop-stage records with units and uncertainty", "location/crop/season-disjoint evaluation split", "forecast origin and held-out observed outcomes", "model assumptions and domain of validity", "calibration/error/interval-coverage metrics with honest denominators", "regional-unit verification", "native Hindi/English safety review", "privacy/retention and independent safety approval"],
};
