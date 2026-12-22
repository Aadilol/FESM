import { test } from 'node:test'
import assert from 'node:assert/strict'
import { rankEvent, newsByCountry, weights } from '../src/news.ts'
const hour = 3600000,
  now = 100 * hour
const report = (source, age = 0, publisherCountry = 'GB') => ({
  title: 'Earthquake damages Tokyo homes ' + source,
  source,
  publisherCountry,
  code: 'JP',
  place: 'Tokyo',
  basis: 'Headline',
  category: 'Climate',
  url: 'https://example.org/' + source,
  published: now - age * hour,
  seen: now,
})
const rank = (rows) => rankEvent(rows, now, 24)
test('Six signals add up to 100 with bounded scores', () => {
  const rows = ['JP', 'GB', 'FR', 'IN', 'AU'].map((code, i) => ({
    ...report(String(i), 0, code),
    local: i === 0,
  }))
  assert.deepEqual(rank(rows).factors, weights)
  assert.equal(rank(rows).score, 100)
  assert.equal(rank([{ ...rows[0], publisherCountry: undefined }]).factors.Reach, 0)
})
test('Regional reposts cannot reset age or manufacture momentum', () => {
  const old = report('BBC Asia', 6)
  assert.deepEqual(rank([report('BBC Health'), old]), rank([old]))
  assert.equal(rank([old, { ...report('Other'), title: old.title }]).factors.Coverage, 10)
  assert.equal(rank([report('A'), report('B')]).factors.Momentum, 10)
  assert.equal(rank([report('A', 4), report('B')]).factors.Momentum, 0)
})
test('Court follow-ups and stale incidents rank below a current emergency', () => {
  const a = report('A')
  assert.ok(
    rank([a]).score > rank([{ ...a, title: 'Court cuts sentence following deadly earthquake' }]).score,
  )
  assert.ok(rankEvent([report('A', 72)], now, 168).decay > 0)
})
test('Country leads and globe order follow significance with no future leakage', () => {
  const quiet = { ...report('Q'), title: 'Local exhibition opens' }
  const foreign = { ...quiet, code: 'AU', url: 'https://example.org/au' }
  const next = { ...report('B'), seen: now + 1 }
  const [first, second] = [
    ...newsByCountry([foreign, quiet, next, report('A')], now, 24, 'All news').values(),
  ]
  assert.equal(first[0].lead.source, 'A')
  assert.equal(first[0].publishers, 1)
  assert.ok(first[0].score > first[1].score && first[0].score > second[0].score)
})
