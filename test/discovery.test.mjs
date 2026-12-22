import { runtime } from '../server/runtime.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { existsSync } from 'node:fs'
import { HOUR } from '../server/ranking.ts'
import { discover, trendFor } from '../server/discovery.ts'
import { schedule } from '../server/schedule.ts'
import { discoveryPosition, project, sphere } from '../src/geometry.ts'

const now = Date.UTC(2026, 11, 20, 12)
function point(title, index, vector = [1, 0], age = 0.5) {
  return {
    vector: new Float32Array(vector),
    post: {
      source: 'DEV',
      title,
      tags: '',
      published: now - age * HOUR,
      url: 'https://dev.to/author' + index + '/article',
    },
  }
}
const samples = [
  point('Solar eclipse shadows cross the coast', 1),
  point('Tracking a solar eclipse with smartphones', 2),
  point('Moon blocks the midday sun', 3),
  point('Eclipse IDE receives a new editor', 4, [0, 1]),
]

test('semantic neighbors group across names and the same keyword alone cannot join', () => {
  const groups = discover(samples, now)
  assert.equal(groups.length, 1)
  assert.match(groups[0].name, /solar eclipse/i)
  assert.equal(groups[0].stories.length, 3)
  assert.ok(groups[0].stories.some((s) => s.title.startsWith('Moon')))
  assert.equal(groups[0].publishers, 3)
  assert.equal(groups[0].trend, 'New')
})

test('single-publisher campaigns, repeated templates, expired posts and pairs stay out', () => {
  const campaign = samples.map(({ post, vector }, i) => ({
    post: { ...post, url: 'https://dev.to/same/story' + i },
    vector,
  }))
  assert.deepEqual(discover(campaign, now), [])
  assert.deepEqual(
    discover(
      ['Blue', 'Red', 'Green'].map((color, i) =>
        point('Download the latest free ' + color + ' theme for your site', i),
      ),
      now,
    ),
    [],
  )
  assert.deepEqual(discover(samples, now + 24 * HOUR), [])
  assert.deepEqual(discover(samples.slice(0, 2), now), [])
  assert.deepEqual(discover([], now), [])
})

test('rolling comparisons distinguish new, rising and active groups at time boundaries', () => {
  const trend = (...hours) =>
    trendFor(
      hours.map((n) => now - n * HOUR),
      now,
    )
  assert.deepEqual(trend(0.5, 1, 1.99), { recent: 3, previous: 0, trend: 'New' })
  assert.deepEqual(trend(0.5, 1, 2, 4), { recent: 2, previous: 1, trend: 'Rising' })
  assert.deepEqual(trend(0.2, 0.3, 2, 3), { recent: 2, previous: 2, trend: 'Active' })
  assert.equal(trend(1, 5, 7).trend, 'Active')
})

test('reordering inputs and gaining posts keep a discovery and its globe position stable', () => {
  const first = discover(samples, now)
  assert.deepEqual(discover([...samples].reverse(), now), first)
  const next = discover([...samples, point('An astronomer explains the solar eclipse', 5)], now, first)
  assert.equal(next[0].key, first[0].key)
  const { lon, lat } = discoveryPosition(next[0])
  assert.deepEqual(discoveryPosition(first[0]), { lon, lat })
  assert.ok(project(-lon, lat, [sphere(lon, lat)])[0].z > 0.999999)
})

test('the last successful result remains available during a short outage but expires', () => {
  const db = new DatabaseSync(':memory:')
  const index = schedule(db, false)
  const groups = discover(samples, now)
  db.prepare("UPDATE discoveries SET payload=?,state='delayed'").run(
    JSON.stringify({ groups, asOf: now, scanned: 4 }),
  )
  assert.equal(index.snapshot(now + 60000).groups[0].key, groups[0].key)
  assert.deepEqual(index.snapshot(now + 11 * 60000).groups, [])
  db.close()
})

test(
  'local MiniLM identifies paraphrases, ignores a distractor, and reuses persisted vectors',
  {
    skip: !existsSync(runtime.models + '/Xenova/all-MiniLM-L6-v2/onnx/model_quantized.onnx'),
  },
  async () => {
    const { vectorsFor } = await import('../server/embeddings.ts')
    const db = new DatabaseSync(':memory:')
    db.exec('CREATE TABLE posts(title TEXT,url TEXT,source TEXT,published INTEGER,tags TEXT)')
    const insert = db.prepare('INSERT INTO posts VALUES (?,?,?,?,?)')
    const texts = [
      'Orcas hunt in coordinated groups to catch seals',
      'How killer whales work together to capture prey',
      'Killer whales hunt seals using teamwork',
      'Killer features in the new database engine',
    ]
    texts.forEach((t, i) =>
      insert.run(t, 'https://dev.to/writer' + i + '/post', 'DEV', now - i * 1000, ''),
    )
    const vectors = await vectorsFor(db, now)
    const result = discover(vectors, now)
    assert.equal(result.length, 1)
    assert.equal(result[0].stories.length, 3)
    assert.ok(result[0].stories.every((s) => s.title !== texts[3]))
    db.exec(
      "CREATE TRIGGER prevent_new BEFORE INSERT ON embeddings BEGIN SELECT RAISE(FAIL, 'unexpected write'); END",
    )
    assert.deepEqual(await vectorsFor(db, now), vectors)
    db.close()
  },
)
