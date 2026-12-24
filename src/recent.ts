import { reportKey, type NewsReport } from './news.ts'
import { week } from './visit.ts'

export type ReadEvent = { id: string; through: number }

export function readEvents(raw: string | null, now: number): ReadEvent[] {
  try {
    const rows = JSON.parse(raw ?? '[]')
    if (Array.isArray(rows)) return rows.filter(row =>
      typeof row?.id === 'string' && row.id && Number.isSafeInteger(row.through) &&
      row.through <= now && row.through >= now - week).slice(0, 10)
  } catch { /* Ignore damaged browser data. */ }
  return []
}

export function recordOpen(rows: ReadEvent[], id: string, through: number) {
  const prior = rows.find(row => row.id === id)
  return [{id, through: Math.max(through, prior?.through ?? 0)}, ...rows.filter(row => row.id !== id)].slice(0,10)
}

export function recentStories(rows: ReadEvent[], reports: NewsReport[], now: number) {
  return rows.flatMap(({id, through}) => {
    if (through < now - week) return []
    const seen = new Set<string>()
    const matches = reports.filter(r => r.eventId === id && r.published <= now && r.seen <= now &&
      (r.observed ?? r.seen) <= now && now - r.published <= week)
      .sort((a,b) => b.published - a.published)
      .filter(r => {
        const key = reportKey(r.url)
        if (seen.has(key)) return false
        seen.add(key)
        return true
      })
    const fresh = matches.filter(r => Math.max(r.observed ?? r.seen, r.published, r.seen) > through).length
    return matches.length ? [{report:matches[0], fresh}] : []
  }).sort((a,b) => Number(!!b.fresh) - Number(!!a.fresh))
}
