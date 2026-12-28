"use client";
import { useState } from "react";
import { messages } from "@/config/messages";
import { Button } from "@/components/ui/button";
import type { Locale } from "@/i18n/locales";
export function MarketChart({locale,title,points,forecast=false}:{locale:Locale;title:string;points:{date:string;value:number|null;lower?:number|null;upper?:number|null}[];forecast?:boolean}) {
 const t=messages[locale].demand, [limit,setLimit]=useState(30);
 const fmt=(v:number|null|undefined)=>typeof v==="number"&&Number.isFinite(v)?new Intl.NumberFormat(locale,{maximumFractionDigits:3}).format(v):t.unknown;
 const valid=points.filter(p=>typeof p.value==="number"&&Number.isFinite(p.value));
 const bounds=valid.flatMap(p=>[p.value!,p.lower??p.value!,p.upper??p.value!]);
 const low=Math.min(0,...bounds),high=Math.max(1,...bounds);
 const times=points.map(p=>Date.parse(p.date.length===7?p.date+"-01":p.date));
 const start=Math.min(...times),end=Math.max(...times),x=(i:number)=>20+(times[i]!-start)/(end-start||1)*560;
 const y=(v:number)=>160-(v-low)/(high-low)*140;
 return <figure className="min-w-0 space-y-3 border-t border-border py-5"><figcaption className="font-semibold">{title}</figcaption>
 {valid.length?<svg viewBox="0 0 600 180" aria-hidden="true" className="h-44 w-full text-primary"><line x1="15" x2="585" y1={y(0)} y2={y(0)} stroke="currentColor" opacity=".4"/>{points.map((p,i)=>p.value===null||!Number.isFinite(p.value)?null:<g key={p.date}>{forecast&&p.lower!=null&&p.upper!=null&&<line x1={x(i)} x2={x(i)} y1={y(p.lower)} y2={y(p.upper)} stroke="currentColor" strokeWidth="4" strokeDasharray="3 2"/>}{forecast?<circle cx={x(i)} cy={y(p.value)} r="4" fill="currentColor"/>:<line x1={x(i)} x2={x(i)} y1={y(0)} y2={y(p.value)} stroke="currentColor" strokeWidth={Math.max(1,Math.min(8,500/points.length))}/>}</g>)}</svg>:<p className="text-muted-foreground">{t.unknown}</p>}
 <div className="flex flex-wrap justify-between gap-2 text-sm text-muted-foreground"><span>{points[0]?.date}</span><span>{t.value}: {valid.length?`${fmt(Math.min(...valid.map(p=>p.value!)))} — ${fmt(Math.max(...valid.map(p=>p.value!)))}`:t.unknown}</span><span>{points.at(-1)?.date}</span></div>
 <details open={forecast || undefined}><summary className="min-h-11 cursor-pointer content-center font-semibold text-primary">{t.more}</summary><div className="overflow-x-auto rounded-control border border-border"><table className="w-full text-left text-sm"><caption className="sr-only">{title}</caption><thead><tr><th className="p-3">{t.date}</th><th className="p-3">{forecast?t.estimate:t.value}</th>{forecast&&<th className="p-3">{t.range}</th>}</tr></thead><tbody>{points.slice(0,limit).map(p=><tr key={p.date} className="border-t border-border"><td className="p-3">{p.date}</td><td className="p-3">{fmt(p.value)}</td>{forecast&&<td className="p-3">{fmt(p.lower)} — {fmt(p.upper)}</td>}</tr>)}</tbody></table></div>
 {points.length>limit&&<Button variant="outline" onClick={()=>setLimit(n=>n+100)}>{t.more}</Button>}
 </details></figure>;
}
