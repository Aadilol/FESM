import { countries } from './geography.ts'
import { publisherName, type EventStory } from './news.ts'
import type { SourceRow } from './health.ts'

export type Area = {name:string; lon:number; lat:number; codes:string[]; zoom:number; parent:string}
export const areas:Area[] = []
function continent(name:string,lon:number,lat:number,parts:[string,number,number,string,number][]) {
  const children = parts.map(([label,x,y,codes,zoom])=>({
    name:label, lon:x, lat:y, codes:codes.split(' '), zoom, parent:name
  }))
  areas.push({name,lon,lat,codes:children.flatMap(a=>a.codes),zoom:name==='Americas'?1.35:1.8,parent:''},...children)
}
continent('Americas',-85,14,[
  ['Northern America',-105,50,'US CA GL BM',1.9],
  ['Central America',-91,17,'MX BZ GT SV HN NI CR PA',4],
  ['Caribbean',-72,17,'AG AI AW BB BL BQ BS CU CW DM DO GD GP HT JM KN KY LC MF MQ MS PR SX TC TT VC VG VI',5],
  ['South America',-60,-15,'AR BO BR CL CO EC FK GF GY PE PY SR UY VE',1.6],
])
continent('Africa',18,2,[
  ['Northern Africa',13,27,'DZ EG EH LY MA SD TN',2.4],
  ['Western Africa',-4,11,'BF BJ CI CV GH GM GN GW LR ML MR NE NG SL SN TG',3],
  ['Central Africa',18,1,'AO CD CF CG CM GA GQ ST TD',3],
  ['Eastern Africa',40,-6,'BI DJ ER ET KE KM MG MU MW MZ RE RW SC SO SS TZ UG YT ZM ZW',2.2],
  ['Southern Africa',24,-25,'BW LS NA SZ ZA',4],
])
continent('Europe',15,52,[
  ['Northern Europe',10,60,'AX DK EE FI FO GB GG IE IM IS JE LT LV NO SE',3],
  ['Western Europe',5,49,'AT BE CH DE FR LI LU MC NL',5],
  ['Southern Europe',15,41,'AD AL BA CY ES GI GR HR IT ME MK MT PT RS SI SM VA XK',3],
  ['Eastern Europe',36,52,'BG BY CZ HU MD PL RO RU SK UA',2.8],
])
continent('Asia',91,30,[
  ['Western Asia',44,31,'AE AM AZ BH GE IL IQ JO KW LB OM PS QA SA SY TR YE',3],
  ['Central Asia',66,43,'KG KZ TJ TM UZ',3],
  ['Southern Asia',76,23,'AF BD BT IN IR LK MV NP PK',2.6],
  ['Eastern Asia',115,38,'CN HK JP KP KR MN MO TW',2.3],
  ['Southeast Asia',111,6,'BN ID KH LA MM MY PH SG TH TL VN',2.2],
])
continent('Oceania',158,-21,[
  ['Australia and New Zealand',151,-31,'AU NZ',2.2],
  ['Melanesia',157,-11,'FJ NC PG SB VU',2.8],
  ['Micronesia',155,8,'FM GU KI MH MP NR PW',2.5],
  ['Polynesia',-160,-14,'AS CK NU PF PN TK TO TV WF WS',2.1],
])
export const continentByCode = new Map(areas.filter(a=>!a.parent).flatMap(a=>a.codes.map(code=>[code,a.name] as const)))
export function regional<T>(map:Map<number,T>,area?:Area) {
  return area ? new Map([...map].filter(([id])=>area.codes.includes(countries[id]?.code))) : map
}
export function localPublishers(feeds:SourceRow[]) {
  const result = new Map<string,Set<string>>()
  for (const f of feeds) {
    if (!f.country) continue
    const set = result.get(f.country) ?? new Set<string>()
    set.add(publisherName(f.name))
    result.set(f.country,set)
  }
  return result
}
export function localPerspective(items:EventStory[],code:string) {
  return items.map(item=>{
    const reports = [...item.reports].sort((a,b)=>Number(b.publisherCountry===code)-Number(a.publisherCountry===code))
    const lead = reports.filter(r=>r.publisherCountry===code).sort((a,b)=>b.published-a.published)[0] ?? item.lead
    return {...item,lead,reports}
  }).sort((a,b)=>Number(b.lead.publisherCountry===code)-Number(a.lead.publisherCountry===code))
}
