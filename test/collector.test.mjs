import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { acquire, cadence, collector, status } from '../server/collector.ts'
import { createStore } from '../server/store.ts'
import { platforms } from '../src/topics.ts'

test('a separate query-only server sees worker updates without creating snapshots', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'fesm-worker-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const file = join(dir, 'pulse.sqlite')
  const writer = new DatabaseSync(file)
  const store = createStore(writer, async (source, published) => [{
    source, published, title: 'A new space telescope', tags: '', url: 'https://example.org/' + source,
  }])
  const reader = new DatabaseSync(file)
  const app = createStore(reader, undefined, false, false)
  reader.exec('PRAGMA query_only=ON')
  const now = Date.now()
  const worker = collector({ ...store, refreshRegional: async () => {} }, acquire(writer, now), () => now)
  try {
    assert.ok(app.snapshot(now - cadence).feeds.every(feed => !feed.count))
    await worker.tick()
    assert.ok(app.snapshot(now + cadence).feeds.some(feed => feed.count))
    assert.equal(reader.prepare('SELECT COUNT(*) n FROM timeline').get().n, 1)
    assert.throws(() => acquire(reader, now), /readonly/)
  } finally {
    await worker.stop()
    await app.close()
    await store.close()
  }
})

test('a second collector can take over only after expiry or release', () => {
  const db = new DatabaseSync(':memory:')
  const first = acquire(db, 0)
  assert.throws(() => acquire(db, 1000), /already owns/)
  first.renew(120000)
  assert.throws(() => acquire(db, 180000), /already owns/)
  const next = acquire(db, 280000)
  assert.throws(() => first.renew(280001), /lease lost/)
  first.release()
  assert.throws(() => acquire(db, 280002), /already owns/)
  next.release()
  acquire(db, 280003).release()
  db.close()
})

test('no visitors needed for minute snapshots, scheduled retries or slow background work', async () => {
  let now = Date.parse('2026-12-15T12:00:00Z')
  let requests = 0
  const db = new DatabaseSync(':memory:')
  const store = createStore(db, async (source, published) => {
    requests++
    if (requests > platforms.length && source === 'Hacker News') throw Error('offline')
    return [{ source, published, title: 'Australian researchers discover new species',
      tags: '', url: 'https://example.org/' + encodeURIComponent(source) }]
  })
  const slow = Promise.withResolvers()
  let regional = 0, indexed = 0
  const worker = collector({
    ...store,
    refreshRegional: () => { regional++; return slow.promise },
    updateIndex: () => { indexed++; return slow.promise },
  }, acquire(db, now), () => now)
  const first = worker.tick()
  assert.equal(worker.tick(), first)
  await first
  assert.equal(requests, platforms.length)
  assert.equal(status(db, now).healthy, true)
  now += cadence
  await worker.tick()
  assert.equal(requests, platforms.length)
  now += cadence
  await worker.tick()
  assert.equal(requests, platforms.length + 1)
  assert.equal(status(db, now).feeds.failed, 1)
  assert.equal(db.prepare('SELECT COUNT(*) n FROM posts').get().n, platforms.length)
  assert.equal(db.prepare('SELECT COUNT(*) n FROM timeline WHERE recorded=1').get().n, 3)
  assert.equal(regional, 1)
  assert.equal(indexed, 1)
  assert.equal(status(db, now + 180000).healthy, false)
  slow.resolve()
  await worker.stop()
  assert.equal(status(db, now).healthy, false)
  assert.equal(worker.tick(), undefined)
  await store.close()
})
