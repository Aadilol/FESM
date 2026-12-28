import type { DatabaseSync } from 'node:sqlite'
import type { Health } from '../src/health.ts'
import { feeds } from './regional.ts'
import { publisherCountry } from './editions.ts'

export function sourceHealth(db: DatabaseSync, now: number, monitored: boolean): Health {
  const worker = monitored && db.prepare("SELECT 1 FROM sqlite_schema WHERE name='collector'").get()
    ? db.prepare('SELECT expires,completed FROM collector WHERE id=1').get() : undefined
  const counts = new Map(db.prepare('SELECT source,count(*) n FROM regional_reports WHERE published>=? AND seen<=? GROUP BY source')
    .all(now - 7 * 86400000, now).map(r => [r.source, Number(r.n)]))
  const status = new Map(db.prepare('SELECT * FROM regional_status LEFT JOIN regional_errors USING(source)')
    .all().map(r => [r.source, r]))
  return {
    cycle: monitored ? Number(worker?.completed ?? 0) : undefined,
    running: monitored ? Number(worker?.expires) > now : undefined,
    regional: Object.keys(feeds).map(name => {
      const row = status.get(name)
      return { name, country:publisherCountry(name), group: 'Regional', count: counts.get(name) ?? 0,
        lastSuccess: Number(row?.success) || null, nextCheck: Number(row?.due) || 0,
        error: row?.error ? String(row.error) : null }
    }),
  }
}
