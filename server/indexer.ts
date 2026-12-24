import { sections } from '../src/communities.ts'
import { background } from './background.ts'
import { openDatabase } from './runtime.ts'
import { discover } from './discovery.ts'
import { linkEvents } from './related.ts'
import { embedTitles, vectorsFor } from './embeddings.ts'
import { needsBackfill, backfill } from './backfill.ts'
import { HOUR } from './ranking.ts'
import type { Discovery } from '../src/topics.ts'

const db = openDatabase()
db.exec('PRAGMA busy_timeout=4000')
const now = Date.now()
try {
  const previous = db.prepare('SELECT payload FROM discoveries WHERE id=1').get()?.payload
  const last: Discovery | undefined = previous ? JSON.parse(String(previous)) : undefined
  const seed = needsBackfill(db)
  if (seed) backfill(db, await vectorsFor(db, now, 168), now)
  const batch = await vectorsFor(db, now)
  const points = batch.filter((p) => p.post.published > now - 24 * HOUR)
  const groups = discover(points, now, last?.groups)
  background(groups, points, now)
  if (db.prepare("SELECT 1 FROM sqlite_schema WHERE name='event_reports'").get()) {
    const reports = db.prepare('SELECT event,title,published FROM event_reports WHERE observed<=? AND published BETWEEN ? AND ? ORDER BY published DESC LIMIT 1000')
      .all(now, now - 24*HOUR, now) as unknown as {event:string;title:string;published:number}[]
    await linkEvents(groups, reports, new Map(points.map(p => [p.post.title,p.vector])),
      rows => embedTitles(db, rows, now)).catch(() => {
        console.warn('Related news matching unavailable for this discovery cycle')
      })
  }
  const mix: Record<string, number> = {}
  for (const { post } of points) {
    const name = sections[post.source] ?? 'Other'
    mix[name] = (mix[name] ?? 0) + 1
  }
  const result: Discovery = { mix, scanned: points.length, asOf: now, state: 'ready', groups }
  db.prepare("UPDATE discoveries SET payload=?,nextRun=?,state='ready' WHERE id=1").run(
    JSON.stringify(result),
    now + 120000,
  )
} finally {
  db.close()
}
