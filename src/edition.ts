import { headlineIndex, newsByCountry, publisherName, splitHeadlines, type NewsReport } from './news.ts'

import { continentByCode as regionByCode, areas } from './regions.ts'
const hour = 3600000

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
  const regional = areas.filter(a=>!a.parent).map(a=>a.name).flatMap(region => take(item => item.region === region))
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
