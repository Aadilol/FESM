import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { gunzipSync } from 'node:zlib'
import { responseCache } from '../server/cache.ts'
import { openHistory } from '../server/history.ts'
import { createStore } from '../server/store.ts'
import { mergeArchive, minute, unpack } from '../src/history.ts'

const decode = async result => JSON.parse(gunzipSync(await result.response.bytes).toString())

test('history shares cold work and patches include replacements, insertions and expiry', async t => {
  const db = new DatabaseSync(':memory:')
  const store = createStore(db)
  t.after(() => store.close())
  const history = openHistory(db)
  let now = Date.UTC(2026, 11, 20, 12)
  const cache = responseCache(store, () => now)
  const record = (asOf, title, kind = 'recorded') => history.record({
    asOf, clusters: [{ count: 1, stories: [{ title }] }],
    discovery: { groups: [] },
  }, kind)
  record(now - 60 * minute, 'expires')
  record(now - minute, 'estimate', 'reconstructed')
  record(now, 'preserved')
  const original = cache.history(1, null)
  const concurrent = cache.history(1, null)
  assert.equal(original.response.bytes, concurrent.response.bytes)
  let frames = unpack(await decode(original))
  assert.equal(cache.history(1, original.version).response, undefined)
  record(now - minute, 'observed')
  now += minute
  record(now, 'latest')
  const change = cache.history(1, original.version)
  const patch = await decode(change)
  assert.equal(patch.frames.length, 2)
  const previous = frames[2]
  frames = mergeArchive(frames, patch)
  assert.equal(frames[1], previous)
  assert.deepEqual(frames.map(f => f.clusters[0].stories[0].title), ['observed', 'preserved', 'latest'])
  assert.deepEqual(frames, unpack(await decode(cache.history(1, null))))
  assert.throws(() => mergeArchive([], patch), /Incomplete/)
  assert.equal((await decode(cache.history(6, original.version))).order, undefined)
  for (let i = 0; i < 3; i++) {
    now += minute
    record(now, 'new ' + i)
    await decode(cache.history(1, null))
  }
  const recovery = await decode(cache.history(1, original.version))
  assert.equal(recovery.order, undefined)
  assert.equal(recovery.frames.length, 6)
})

test('failed archive builds are retried and pulse bodies expire with their snapshots', async t => {
  const store = createStore(new DatabaseSync(':memory:'))
  t.after(() => store.close())
  let now = Date.now(), reads = 0
  const cache = responseCache({
    ...store,
    historyPayloads() {
      if (!reads++) throw Error('temporary failure')
      return []
    },
  }, () => now)
  await assert.rejects(cache.history(24, null).response.bytes, /temporary/)
  assert.deepEqual((await decode(cache.history(24, null))).frames, [])
  const first = cache.pulse()
  assert.equal(cache.pulse(), first)
  now += minute
  const next = cache.pulse()
  assert.notEqual(next.tag, first.tag)
  assert.equal(JSON.parse(gunzipSync(await next.bytes).toString()).asOf, now)
})
