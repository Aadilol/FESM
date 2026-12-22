import type { DatabaseSync } from 'node:sqlite'
import { gzipSync, gunzipSync } from 'node:zlib'
import type { Snapshot } from '../src/topics.ts'
import { pack, minute, hour, type RangeHours, type Moment } from '../src/history.ts'

const retention = 30 * 24 * hour

export function openHistory(db: DatabaseSync) {
  db.exec(`CREATE TABLE IF NOT EXISTS timeline (
   minute INTEGER PRIMARY KEY, at INTEGER NOT NULL, recorded INTEGER NOT NULL, payload BLOB NOT NULL
 );
 CREATE INDEX IF NOT EXISTS timeline_at ON timeline(at);`)
  const save = db.prepare(`INSERT INTO timeline(minute,at,recorded,payload) VALUES (?,?,?,?)
 ON CONFLICT(minute) DO UPDATE SET at=excluded.at,recorded=1,payload=excluded.payload
 WHERE excluded.recorded=1 AND timeline.recorded=0`)
  const prune = db.prepare('DELETE FROM timeline WHERE at<?')
  const first = db.prepare('SELECT min(at) AS t FROM timeline WHERE at BETWEEN ? AND ?')
  const range = db.prepare('SELECT at,recorded FROM timeline WHERE at BETWEEN ? AND ? ORDER BY at')
  const read = db.prepare('SELECT payload FROM timeline WHERE at=?')
  const has = db.prepare('SELECT recorded FROM timeline WHERE minute=?')
  let lastPrune = 0
  function record(snapshot: Snapshot, kind: Moment['kind'] = 'recorded') {
    const { asOf } = snapshot
    if (!snapshot.clusters.some((c) => c.count)) return
    const slot = Math.floor(asOf / minute)
    const exists = has.get(slot)
    if (exists && (exists.recorded || kind === 'reconstructed')) return
    const data = gzipSync(JSON.stringify({ ...snapshot, kind }), { level: 2 })
    save.run(slot, asOf, Number(kind === 'recorded'), data)
    if (kind === 'recorded' && asOf - lastPrune >= hour) {
      prune.run(asOf - retention)
      lastPrune = asOf
    }
  }
  function select(hours: RangeHours, end: number, full = false) {
    const earliest = Number(first.get(end - retention, end)?.t ?? end)
    const start = Math.max(earliest, end - hours * hour)
    const rows = range.all(start, end)
    const kinds = new Map(rows.map(r => [Number(r.at), Boolean(r.recorded)]))
    const times = [...kinds.keys()]
    // Preserve detail near the present, even when exporting a full month offline.
    const choose = new Map<number, number>()
    for (const t of times) {
      const age = end - t
      const step = full
        ? age <= 6 * hour
          ? minute
          : age <= 24 * hour
            ? 5 * minute
            : age <= 168 * hour
              ? 30 * minute
              : 2 * hour
        : Math.max(1, Math.ceil((end - start) / minute / 360)) * minute
      // Anchor online buckets to wall time so one new minute doesn't reshuffle the archive.
      const bucket = full ? end - Math.floor(age / step) * step : Math.floor(t / step) * step
      choose.set(bucket, t)
    }
    if (times.length) choose.set(-1, times[0])
    const selected = [...new Set(choose.values())].sort((a, b) => a - b)
    // Recorded frames can replace reconstructed ones, even at the same timestamp.
    return { first: earliest, keys: selected.map(t => kinds.get(t) ? t : -t) }
  }
  function payloads(keys: number[]) {
    return keys.map(key => read.get(Math.abs(key))!.payload as Uint8Array)
  }
  function archive(hours: RangeHours, end: number, full = false) {
    const plan = select(hours, end, full)
    return pack(payloads(plan.keys).map(data => JSON.parse(gunzipSync(data).toString()) as Moment), plan.first)
  }
  return { record, archive, select, payloads }
}
