type RecordValue = Record<string, unknown>;
const object = (v: unknown): v is RecordValue => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const optionalNumber = (v: unknown) => v === null || finite(v);
function forecast(v: unknown): boolean {
 if (!object(v)) return false;
 if (["DISABLED_UNVALIDATED","INSUFFICIENT_COMPARABLE_DATA"].includes(String(v.status))) return v.forecast === null;
 if (v.status !== "EXPERIMENTAL_ONLY" || !object(v.forecast)) return false;
 const f=v.forecast;
 return f.uncertainty === "HIGH" && f.confidenceLevel === null && f.guarantees === false
  && Array.isArray(f.points) && f.points.length>=1 && f.points.length<=7 && f.points.every(p=>object(p)&&typeof p.date==="string"&&Number.isFinite(Date.parse(p.date))&&[p.estimate,p.lower,p.upper].every(optionalNumber)
    && [p.estimate,p.lower,p.upper].every(n=>n===null||(finite(n)&&n>=0)) && (p.lower===null||p.upper===null||Number(p.lower)<=Number(p.upper)))
  && object(f.backtest) && Array.isArray(f.backtest.evaluation) && f.backtest.evaluation.length<=7 && f.backtest.evaluation.every(e=>object(e)&&Number.isInteger(e.samples)&&Number(e.samples)>=0&&[e.mae,e.rmse].every(n=>n===null||(finite(n)&&n>=0)));
}
export function validMarketResponse(path: string, value: unknown): boolean {
 if (!object(value)) return false;
 const route=path.split("?")[0];
 if (route==="markets/forecast/capabilities") return typeof value.available==="boolean"&&value.productionValidated===false&&value.maxHorizonDays===7;
 if (route==="markets/forecast") return forecast(value);
 if (route==="markets/planning") {
  if(value.status==="DISABLED_UNVALIDATED")return value.planning===null;
  return value.status==="HYPOTHETICAL_COMPARISON_ONLY"&&object(value.farmContext)&&typeof value.farmContext.contextReadAt==="string"
   &&Array.isArray(value.farmContext.parcels)&&value.farmContext.parcels.length<=100&&value.farmContext.parcels.every(p=>object(p)&&typeof p.name==="string"&&finite(p.recordedArea)&&["ACRE","HECTARE","BIGHA"].includes(String(p.recordedUnit))&&Array.isArray(p.recordedConditions)&&p.recordedConditions.every(c=>object(c)&&optionalNumber(c.ph)&&typeof c.updatedAt==="string"))
   &&Array.isArray(value.comparisons)&&value.comparisons.length<=2&&value.comparisons.every(forecast);
 }
 return Array.isArray(value.items);
}
