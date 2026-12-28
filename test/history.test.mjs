import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import {
  advance,
  frameAt,
  hour,
  minute,
  pack,
  unpack,
  trackConversation,
  windowFrames, snapshotAt,
} from '../src/history.ts'
import { openHistory } from '../server/history.ts'
import { createStore } from '../server/store.ts'
import { backfill, needsBackfill } from '../server/backfill.ts'
import { rank } from '../server/ranking.ts'

const now = Date.UTC(2026, 11, 20, 12)
const posts = [
  'Solar eclipse shadows cross the coast',
  'Tracking a solar eclipse with smartphones',
  'Moon blocks the midday sun',
].map((title, i) => ({
  source: 'DEV',
  title,
  tags: '',
  published: now - (4 - i) * minute,
  url: 'https://dev.to/author' + i + '/article',
}))

function sample(asOf, groups = [], items = posts) {
  return {
    asOf,
    clusters: rank(items, asOf),
    feeds: [],
    discovery: { asOf, groups, state: 'ready', scanned: items.length },
  }
}

test('only one capture per minute, preferring recorded data and keeping edits distinct', () => {
  const db = new DatabaseSync(':memory:')
  const history = openHistory(db)
  history.record(sample(now - minute, [], []))
  history.record(sample(now), 'reconstructed')
  history.record(sample(now + 1000))
  history.record(sample(now + 2000))
  history.record(sample(now + 3000), 'reconstructed')
  history.record(
    sample(now + minute, [], [{ ...posts[0], title: 'Revised headline' }, ...posts.slice(1)]),
  )
  const saved = history.archive(1, now + minute)
  assert.equal(saved.stories.length, 4)
  const frames = unpack(saved)
  assert.deepEqual(
    frames.map((f) => f.asOf),
    [now + 1000, now + minute],
  )
  assert.ok(frames.every((f) => f.kind === 'recorded'))
  assert.deepEqual(pack(frames, saved.first), saved)
  assert.equal(history.archive(1, now + 500).frames.length, 0)
  db.close()
})

test('retention, ordered sampling and the start and end of dense archives', () => {
  const db = new DatabaseSync(':memory:')
  const history = openHistory(db)
  const t = now - 721 * hour
  history.record(sample(t, [], [{ ...posts[0], published: t }]))
  for (let i = 0; i <= 400; i++) history.record(sample(now + i * minute))
  const end = now + 400 * minute
  const { frames, first } = history.archive(24, end)
  assert.equal(first, now)
  assert.equal(frames[0].asOf, now)
  assert.equal(frames.at(-1).asOf, end)
  assert.ok(frames.length <= 362)
  assert.ok(frames.every((f, i) => !i || f.asOf > frames[i - 1].asOf))
  assert.equal(db.prepare('SELECT min(at) AS first FROM timeline').get().first, now)
  db.close()
})

test('reconstruction respects publication times and stops before the first observed snapshot', async () => {
  const db = new DatabaseSync(':memory:')
  const store = createStore(db)
  const insert = db.prepare('INSERT INTO posts(source,url,title,published,tags) VALUES(?,?,?,?,?)')
  for (const p of posts) insert.run(p.source, p.url, p.title, p.published, p.tags)
  store.snapshot(now - minute)
  assert.ok(needsBackfill(db))
  backfill(
    db,
    posts.map((post) => ({ post, vector: new Float32Array([1, 0]) })),
    now,
  )
  assert.ok(!needsBackfill(db))
  const frames = unpack(store.archive(24, now))
  assert.deepEqual(
    frames.map((f) => f.clusters.reduce((n, c) => n + c.count, 0)),
    [1, 2, 3, 3],
  )
  assert.deepEqual(
    frames.map((f) => f.discovery.groups.length),
    [0, 0, 1, 0],
  )
  assert.equal(frames.at(-1).kind, 'recorded')
  for (const f of frames)
    for (const group of [...f.clusters, ...f.discovery.groups])
      assert.ok(group.stories.every((s) => s.published <= f.asOf))
  await store.close()
})

test('scrubbing holds the earlier snapshot through gaps and a full range plays in a minute', () => {
  const frames = [0, 1, 2, 2.75, 4].map((h) => ({ asOf: now + h * hour }))
  assert.deepEqual(windowFrames(frames, 1), frames.slice(-1))
  assert.deepEqual(windowFrames(frames, 6), frames)
  assert.deepEqual(windowFrames([], 1), [])
  assert.equal(frameAt(frames, now + hour - 1), 0)
  assert.equal(frameAt(frames, now + hour), 1)
  assert.equal(frameAt(frames, now + 3 * hour), 3)
  const end = now + 24 * hour
  assert.equal(advance(now, 30000, now, end, 1), now + 12 * hour)
  assert.equal(advance(now, 60000, now, end, 1), end)
  assert.equal(advance(now, 15000, now, end, 4), end)
  assert.equal(advance(end - 1, 50, now, end, 0.5), end)
})

test('a selected conversation follows shared evidence across the reconstruction boundary', () => {
  const earlier = { name: 'Solar eclipse', key: 'early', stories: posts }
  const other = { ...earlier, key: 'other', stories: [posts[0], posts[1], { ...posts[2], url: 'other' }] }
  const current = { ...earlier, key: 'current', name: 'Moon shadows' }
  const frames = [other, earlier, current].map((g, i) => ({
    ...sample(now + i * minute, [g]),
    kind: i === 2 ? 'recorded' : 'reconstructed',
  }))
  assert.deepEqual(trackConversation(frames, current), [undefined, earlier, current])
  assert.deepEqual(trackConversation(frames, earlier), [undefined, earlier, current])
})

test('a requested time before the first saved snapshot has no displayed frame', () => {
  const frames = [{ asOf: 10 }, { asOf: 20 }]
  assert.equal(snapshotAt(frames, 9), undefined)
  assert.equal(snapshotAt(frames, 15), frames[0])
  assert.equal(snapshotAt(frames, 20), frames[1])
  assert.equal(snapshotAt([], 20), undefined)
})

test('older archives preserve topic IDs and pad newly added continents with zero counts', async () => {
  const { aroundTheWeb, topics } = await import('../src/topics.ts')
  const older = sample(now)
  older.clusters = older.clusters.slice(0, aroundTheWeb + 1)
  older.clusters[aroundTheWeb].count = 17
  const [restored] = unpack(pack([older], older.asOf))
  assert.equal(restored.clusters.length, topics.length)
  assert.equal(restored.clusters[aroundTheWeb].count, 17)
  assert.ok(restored.clusters.slice(aroundTheWeb + 1).every(topic => topic.count === 0))
})
