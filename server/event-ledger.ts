import type { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { newsByCountry, reportKey, type NewsReport } from '../src/news.ts'
import type { Evidence } from '../src/evolution.ts'
import { publicLink } from './source.ts'

const day = 86400000
type Entry = { url: string; event: string; start: number; observed: number }

export function eventHistory(db: DatabaseSync, event: string, at: number, now = Date.now()) {
  // Both clocks matter. A backdated article must not appear before FESM collected it.
  return db.prepare(`SELECT url, title, source, country AS code, published, observed
    FROM event_reports WHERE event=? AND observed BETWEEN ? AND ? AND published<=?
    ORDER BY observed,published,url`).all(event, now - 30 * day, at, at) as unknown as Evidence[]
}

export function snapshotEventHistory(db: DatabaseSync, news: NewsReport[], at: number) {
  const events = new Set(news.flatMap(report =>
    report.eventId && report.seen <= at && report.published <= at ? [report.eventId] : []))
  const history: Record<string, Evidence[]> = Object.create(null)
  for (const event of events) {
    const rows = eventHistory(db, event, at, at).filter(report => {
      try { return publicLink(new URL(report.url)) } catch { return false }
    })
    if (rows.length) history[event] = rows
  }
  return history
}

// Each row is an observation, independent of the headline currently leading a card.
// Only the collector assigns identities. API readers can open a fresh database before it runs.
export function eventLedger(db: DatabaseSync, writer: boolean) {
  db.exec(`CREATE TABLE IF NOT EXISTS event_reports(
    url TEXT PRIMARY KEY, event TEXT NOT NULL, start INTEGER NOT NULL, observed INTEGER NOT NULL,
    published INTEGER NOT NULL, title TEXT NOT NULL, source TEXT NOT NULL, country TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS event_history ON event_reports(event,observed);
  CREATE INDEX IF NOT EXISTS event_age ON event_reports(observed);`)
  const read = db.prepare('SELECT url,event,start,observed FROM event_reports WHERE observed>=?')
  const add = db.prepare('INSERT INTO event_reports VALUES(?,?,?,?,?,?,?,?)')
  const merge = db.prepare('UPDATE event_reports SET event=?, start=? WHERE event=?')
  const expire = db.prepare('DELETE FROM event_reports WHERE observed<?')
  return (reports: NewsReport[], now: number) => {
    const known = new Map((read.all(now - 30 * day) as unknown as Entry[]).map(row => [row.url,row]))
    const eligible = reports.filter(r => r.published <= now && r.seen <= now)
    if (writer) {
      expire.run(now - 30 * day)
      if (eligible.some(r => !known.has(reportKey(r.url)))) {
        const groups = newsByCountry(eligible, now, 168, 'All news')
        const visited = new Set<string>()
        db.exec('BEGIN IMMEDIATE')
        try {
          for (const story of [...groups.values()].flat()) {
            const members = story.shared?.reports ?? story.reports
            const first = reportKey(members[0].url)
            if (visited.has(first)) continue
            visited.add(first)
            const prior = members.flatMap(r => known.get(reportKey(r.url)) ?? [])
              .sort((a,b) => a.start - b.start || a.event.localeCompare(b.event))
            const event = prior[0]?.event ?? randomUUID()
            const start = Math.min(prior[0]?.start ?? now, ...members.map(r => r.seen))
            // Later cross-border evidence may unite two previously separate stories.
            for (const id of new Set(prior.map(row => row.event))) {
              if (id === event && start === prior[0].start) continue
              merge.run(event, start, id)
              for (const row of known.values()) if (row.event === id) Object.assign(row, {event,start})
            }
            for (const r of members) {
              const url = reportKey(r.url)
              if (known.has(url)) continue
              const observed = Math.max(r.seen, r.published)
              add.run(url,event,start,observed,r.published,r.title,r.source,r.code)
              known.set(url,{url,event,start,observed})
            }
          }
          db.exec('COMMIT')
        } catch (error) {
          db.exec('ROLLBACK')
          throw error
        }
      }
    }
    return reports.map(r => {
      const row = known.get(reportKey(r.url))
      return row ? {...r, eventId:row.event, eventStart:row.start, observed:row.observed} : r
    })
  }
}
