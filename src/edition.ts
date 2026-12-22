import { headlineIndex, newsByCountry, publisherName, splitHeadlines, type NewsReport } from './news.ts'

const hour = 3600000
const regions = {
  Americas:'AG AI AR AW BB BL BM BO BQ BR BS BZ CA CL CO CR CU CW DM DO EC FK GD GF GL GP GT GY HN HT JM KN KY LC MF MQ MS MX NI PA PE PM PR PY SR SV SX TC TT US UY VC VE VG VI',
  Africa:'AO BF BI BJ BW CD CF CG CI CM CV DJ DZ EG EH ER ET GA GH GM GN GQ GW KE KM LR LS LY MA MG ML MR MU MW MZ NA NE NG RE RW SC SD SL SN SO SS ST SZ TD TG TN TZ UG YT ZA ZM ZW',
  Europe:'AD AL AT AX BA BE BG BY CH CY CZ DE DK EE ES FI FO FR GB GG GI GR HR HU IE IM IS IT JE LI LT LU LV MC MD ME MK MT NL NO PL PT RO RS RU SE SI SK SM UA VA XK',
  Asia:'AE AF AM AZ BD BH BN BT CN GE HK ID IL IN IQ IR JO JP KG KH KP KR KW KZ LA LB LK MM MN MO MV MY NP OM PH PK PS QA SA SG SY TH TJ TL TM TR TW UZ VN YE',
  Oceania:'AS AU CK FJ FM GU KI MH MP NC NF NR NU NZ PF PG PN PW SB TK TO TV VU WF WS',
}
const regionByCode = new Map(Object.entries(regions).flatMap(([region,codes]) =>
  codes.split(' ').map(code => [code,region] as const)))

// Fixed 06:00 and 18:00 cutoffs in Trinidad and Tobago (UTC−4).
export function editionSlot(at:number) {
  return Math.floor((at - 10*hour)/(12*hour))*12*hour + 10*hour
}
export const editionName = (at:number) => new Date(editionSlot(at)).getUTCHours() === 10 ? 'Morning' : 'Evening'

export type Feature = {
  report: NewsReport
  region: string
  publishers: number
  reports: number
  latest: number
  earlier: number
  countries: string[]
}
export type Edition = {
  at: number
  lead: Feature
  developing: Feature[]
  regional: Feature[]
  discovery: Feature[]
  more: Feature[]
}

export function composeEdition(news:NewsReport[], at:number): Edition | undefined {
  const index = headlineIndex(newsByCountry(news,at,24,'All news'),false)
  const {headlines} = splitHeadlines(index,[],0)
  const ids = new Set<string>()
  const pool: Feature[] = []
  for (const {event,report} of headlines) {
    const rows = event.shared?.reports ?? event.reports
    if (rows.some(r => r.eventId && ids.has(r.eventId))) continue
    for (const r of rows) if (r.eventId) ids.add(r.eventId)
    const latest = rows.filter(r => r.published > at - 6*hour).length
    pool.push({report, region:regionByCode.get(report.code) ?? 'World',
      publishers:new Set(rows.map(r => publisherName(r.source))).size,
      countries:[...new Set(rows.map(r => r.code))], reports:rows.length, latest, earlier:rows.length-latest})
  }
  const lead = pool.shift()
  if (!lead) return
  const used = new Set([lead.report.source])
  function take(matches:(item:Feature)=>boolean) {
    let i = pool.findIndex(item => matches(item) && !used.has(item.report.source))
    if (i < 0) i = pool.findIndex(matches)
    if (i < 0) return []
    const [item] = pool.splice(i,1)
    used.add(item.report.source)
    return [item]
  }
  const regional = Object.keys(regions).flatMap(region => take(item => item.region === region))
  const developing = Array.from({length:4}).flatMap(() => take(item => item.latest > 0 && item.earlier > 0))
  const discovery = ['Science','Health','Climate','Sport'].flatMap(category =>
    take(item => item.report.category === category && item.publishers <= 2))
  const more = Array.from({length:6}).flatMap(() => take(() => true))
  return {at,lead,regional,developing,discovery,more}
}

export function readingList(edition:Edition, extended:boolean) {
  const {lead,regional,developing,discovery,more} = edition
  const updates = developing.slice(0,extended ? 4 : 2)
  const finds = discovery.slice(0,extended ? 4 : 1)
  const extra = extended ? more : more.slice(0,Math.max(0,4-regional.length-updates.length-finds.length))
  const items = [lead,...updates,...regional,...finds,...extra]
  // Allow half a minute to scan each story and its coverage. External articles are excluded.
  return {updates,finds,extra,items,minutes:Math.ceil(items.length/2)}
}
