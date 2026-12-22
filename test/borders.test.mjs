import { test } from 'node:test'
import assert from 'node:assert/strict'
import { newsByCountry } from '../src/news.ts'
const hour = 3600000,
  now = 100 * hour
const report = (code, title, age = 0) => ({
  code,
  title,
  published: now - age * hour,
  seen: now,
  url: 'https://example.com/' + code,
  source: 'BBC Asia',
  category: 'Climate',
  place: code,
  basis: 'Headline',
  confidence: 'High',
})
const linked = (rows, at = now) =>
  [...newsByCountry(rows, at, 168, 'All news', false, false, true).values()].flat()
test('Named storm links three countries in time order without changing national counts', () => {
  const rows = [
    report('IN', 'Cyclone Mira makes landfall in India', 20),
    report('BD', 'Bangladesh prepares for Cyclone Mira', 24),
    report('MM', 'Cyclone Mira brings rain to Myanmar'),
  ]
  const events = linked(rows)
  assert.equal(events.length, 3)
  assert.ok(events.every((e) => e.reports.length === 1 && e.shared === events[0].shared))
  assert.equal(events[0].shared.publishers, 1)
  assert.deepEqual(events[0].shared.codes, ['BD', 'IN', 'MM'])
  assert.deepEqual(linked([...rows].reverse()), events)
})
test('Different categories can describe the same named disruption', () => {
  const a = report('SK', 'Cyberattack temporarily shuts down Orlen petrol stations across Slovakia')
  const b = {
    ...report('LT', 'Orlen petrol stations in Lithuania resume operations after cyberattack'),
    category: 'Economy',
  }
  assert.equal(linked([a, b]).length, 2)
})
test('Generic hazards, a foreign publisher and duplicate URLs are insufficient', () => {
  const a = { ...report('IN', 'Floods leave thousands displaced in India'), publisherCountry: 'BD' }
  const b = report('BD', 'Floods leave thousands displaced in Bangladesh')
  assert.equal(linked([a, b]).length, 0)
  a.affected = [{ code: 'BD', evidence: 'Water also affected Bangladesh' }]
  assert.equal(linked([a, b]).length, 2)
  assert.equal(linked([a, { ...b, url: a.url + '?utm_source=test' }]).length, 0)
})
test('Time and feed filters apply before linking and block transitive chains', () => {
  const rows = ['IN', 'BD', 'MM'].map((code, i) => report(code, 'Cyclone Mira approaches coast', i * 30))
  assert.equal(linked(rows).length, 2)
  assert.equal(linked(rows.slice(0, 2).map((r, i) => ({ ...r, seen: now + i }))).length, 0)
  assert.equal(newsByCountry(rows, now, 168, 'All news', true, false, true).size, 0)
  assert.equal(linked([rows[0], report('BD', 'Cyclone Sana approaches coast')]).length, 0)
})
