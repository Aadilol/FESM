import { publisherName, rankEvent, reportKey, type NewsReport } from './news.ts'
import type { Conversation } from './topics.ts'
import type { Signal } from './emerging.ts'

export const week = 7 * 86400000
export type Visit = {
  at: number
  through: number
  activity?: Record<string, { posts:number; signal?:boolean }>
}
export function activity(groups: Conversation[], signals: Signal[]) {
  const levels = new Map(signals.map(s => [s.group.key,s.strong]))
  return Object.fromEntries(groups.map(g => [g.key,{ posts:g.recent, signal:levels.get(g.key) }]))
}

export function conversationChanges(groups: Conversation[], before: Visit, after: Visit) {
  if (after.at <= before.at || after.at - before.at > week) return []
  return groups.flatMap(group => {
    const old = before.activity?.[group.key], current = after.activity?.[group.key]
    if (!old || !current || !Number.isSafeInteger(old.posts)) return []
    const delta = current.posts - old.posts
    const promoted = old.signal === false && current.signal === true
    if (!promoted && (Math.abs(delta) < 3 || Math.abs(delta) * 2 < old.posts)) return []
    return [{group, previous:old.posts, delta, promoted}]
  }).sort((a,b) => Number(b.promoted)-Number(a.promoted) || Math.abs(b.delta)-Math.abs(a.delta)).slice(0,5)
}
export function checkpoint(reports: NewsReport[], at: number): Visit | undefined {
  // A feed batch can arrive between the collector's snapshot and an API read.
  // Use the last fully indexed portion so the next visit cannot skip those rows.
  let boundary = at + 1
  for (const r of reports) {
    if (r.seen > at || r.published > at) continue
    if (!r.eventId || !r.observed) boundary = Math.min(boundary,Math.max(r.seen,r.published))
  }
  let through = 0
  for (const r of reports)
    if (r.observed && r.observed < boundary && r.seen <= at && r.published <= at)
      through = Math.max(through, r.observed)
  if (through) return { at, through }
}

const publishers = (rows: NewsReport[]) => new Set(rows.map(r => publisherName(r.source)))
export function changesSince(reports: NewsReport[], visit: Visit, at: number) {
  const since = Math.max(at - week, visit.through)
  const groups = new Map<string, NewsReport[]>()
  const urls = new Set<string>()
  for (const r of reports) {
    if (!r.eventId || !r.observed || r.observed > at || r.seen > at ||
      r.published > at || r.published < at - week) continue
    const url = reportKey(r.url)
    if (urls.has(url)) continue
    urls.add(url)
    const rows = groups.get(r.eventId) ?? []
    rows.push(r)
    groups.set(r.eventId, rows)
  }
  return [...groups].flatMap(([id, rows]) => {
    const fresh = rows.filter(r => r.observed! > since).sort((a,b) => b.published - a.published)
    if (!fresh.length) return []
    const prior = rows.filter(r => r.observed! <= since)
    const oldSources = publishers(prior)
    const sources = publishers(rows)
    const added = sources.size - oldSources.size
    const codes = new Set(prior.map(r => r.code))
    const spread = [...new Set(fresh.map(r => r.code))].filter(c => !codes.has(c))
    const isNew = !prior.length && (fresh[0].eventStart ?? fresh[0].observed!) > since
    const rank = rankEvent(rows,at,168)
    const major = !isNew && prior.length > 0 && oldSources.size < 3 && sources.size >= 3 && added >= 2
    const status = isNew ? 'New' : major ? 'Gaining coverage' :
      prior.length && spread.length ? 'New country' : 'Developing'
    if (isNew && sources.size < 2 && rank.factors.Impact < 12) return []
    if (!isNew && !added && !spread.length && fresh.every(r =>
      prior.some(p => p.title.toLowerCase() === r.title.toLowerCase()))) return []
    return [{id, lead:fresh[0], fresh, status, count:sources.size, added,
      spread:prior.length ? spread : [], score:rank.score}]
  }).sort((a,b) => b.score - a.score || b.lead.published - a.lead.published)
}
