import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import type { createStore } from './store.ts'

export const cadence = 60_000
export const lifetime = 150_000

// One owner per SQLite volume. An abandoned lease expires after a hard stop.
export function acquire(db: DatabaseSync, now = Date.now()) {
  db.exec(`PRAGMA busy_timeout=4000;
    CREATE TABLE IF NOT EXISTS collector (
      id INTEGER PRIMARY KEY, owner TEXT, expires INTEGER, completed INTEGER
    )`)
  const owner = randomUUID()
  const claim = db.prepare(`INSERT INTO collector(id, owner, expires) VALUES(1, ?, ?)
    ON CONFLICT(id) DO UPDATE SET owner=excluded.owner, expires=excluded.expires,
      completed=NULL WHERE expires<=?`)
  if (!claim.run(owner, now + lifetime, now).changes)
    throw Error('A collector already owns this database')
  const renew = db.prepare('UPDATE collector SET expires=? WHERE id=1 AND owner=?')
  const finish = db.prepare('UPDATE collector SET completed=? WHERE id=1 AND owner=?')
  const release = db.prepare('UPDATE collector SET expires=0 WHERE id=1 AND owner=?')
  return {
    owner,
    renew(time: number) {
      if (!renew.run(time + lifetime, owner).changes) throw Error('Collector lease lost')
    },
    finish(time: number) {
      if (!finish.run(time, owner).changes) throw Error('Collector lease lost')
    },
    release() { release.run(owner) },
  }
}

export function status(db: DatabaseSync, now = Date.now()) {
  const row = db.prepare('SELECT expires,completed FROM collector WHERE id=1').get()
  const lastCycle = Number(row?.completed || 0)
  const healthy = Number(row?.expires) > now && lastCycle > 0 && now - lastCycle < lifetime
  const feeds = db.prepare(`SELECT COUNT(*) total, COUNT(error) failed, MAX(lastSuccess) latest
    FROM feeds`).get()
  const regional = db.prepare(`SELECT COUNT(*) checked, MAX(success) latest FROM regional_status`).get()
  const lastSnapshot = db.prepare('SELECT MAX(at) t FROM timeline WHERE recorded=1').get()?.t
  return { healthy, lastCycle, lastSnapshot, feeds, regional }
}

type Jobs = Pick<ReturnType<typeof createStore>,
  'refreshFeeds' | 'refreshRegional' | 'updateIndex' | 'snapshot' | 'stopRegional'>

export function collector(store: Jobs, lease: ReturnType<typeof acquire>, clock = Date.now) {
  let stopped = false
  let primary: Promise<void> | undefined
  let regional: Promise<void> | undefined
  let indexing: Promise<void> | undefined

  async function collect(now: number) {
    await store.refreshFeeds(now)
    if (stopped) return
    const at = clock()
    lease.renew(at)
    const { feeds } = store.snapshot(at)
    lease.finish(at)
    console.log('Collected', new Date(at).toISOString(), 'feed errors', feeds.filter(f => f.error).length)
    indexing ??= store.updateIndex(at)
      .catch(error => console.error('Index update failed', error))
      .finally(() => { indexing = undefined })
  }

  return {
    tick() {
      if (stopped) return
      const now = clock()
      lease.renew(now)
      regional ??= store.refreshRegional(now)
        .catch(error => console.error('Regional refresh failed', error))
        .finally(() => { regional = undefined })
      primary ??= collect(now).finally(() => { primary = undefined })
      return primary
    },
    async stop() {
      stopped = true
      store.stopRegional()
      await Promise.allSettled([primary, regional, indexing])
      lease.release()
    },
  }
}
