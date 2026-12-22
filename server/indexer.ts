import { sections } from '../src/communities.ts'
import { background } from './background.ts'
import { DatabaseSync } from 'node:sqlite'
import { discover } from './discovery.ts'
import { vectorsFor } from './embeddings.ts'
import { needsBackfill, backfill } from './backfill.ts'
import { HOUR } from './ranking.ts'
import type { Discovery } from '../src/topics.ts'

const db = new DatabaseSync('.murmur/pulse.sqlite')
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
