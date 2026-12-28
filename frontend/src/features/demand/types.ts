export type Series = {
 id: string; dimensions: { commodity:string; variety:string; grade:string|null; state:string; district:string; mandi:string; source:string };
 points: { date:string; price:number; arrivalsTonnes:number|null; yearOverYearPercent:number|null }[];
 monthly: { month:string; meanPrice:number }[];
 seasonality: { month:string; observedYears:number; meanOfYearMonthlyMeans:number|null }[];
 dailyLogReturnSampleStdDev:number|null; volatilityReturnPairs:number; priceChangePercent:number|null;
 coverage:{observedDays:number; calendarDays:number; missingCalendarDays:number};
 arrivals:{reportedDays:number}; yearOverYear:{matchedDays:number}; historicalComparison:{percentChange:number|null};
 latestReportingDate:string; latestIngestedAt:string; freshness:string;
};
export type Analytics = {items:Series[]; total:number; more:boolean; generatedAt:string; regionalDifferences:{date:string; market:string; referenceMarket:string; difference:number}[]};
export type Forecast = {status:string; sourceReferences?:string[]; forecast?:null|{
 points:{date:string; estimate:number|null; lower:number|null; upper:number|null}[];
 backtest:{evaluation:{horizonDays:number; samples:number; mae:number|null; rmse:number|null}[]};
}};
export type Planning = {status:string; comparisons?:Forecast[]; farmContext?:{contextReadAt:string; parcels:{name:string; recordedArea:number; recordedUnit:string; recordedConditions:{kind:string; source:string|null; ph:number|null; testDate:string|null; updatedAt:string; irrigationMethod?:string|null; waterAvailability?:string|null}[]}[]}};
