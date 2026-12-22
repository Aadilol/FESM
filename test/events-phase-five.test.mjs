import { test } from 'node:test'
import assert from 'node:assert/strict'
import { conversationTitle } from '../server/discovery.ts'
import { newsByCountry } from '../src/news.ts'

const hour = 3600000
const now = 100 * hour
const report = (title, source, place = 'Tokyo') => ({
  title,
  source,
  place,
  code: 'JP',
  basis: 'GeoNames · Headline',
  category: 'Climate',
  published: now - hour,
  seen: now,
  url: 'https://example.org/' + source,
})
const events = (rows) => [...newsByCountry(rows, now, 168, 'All news').values()].flat()

test('Discovery keeps the object of a shutdown and prefers a short source title over a caption', () => {
  const title = 'OpenAI shuts down experimental model'
  assert.equal(conversationTitle('OpenAI shuts down', [title]), title)
  assert.equal(conversationTitle('Solstice', ['Happy solstice! #snow', 'Solstice']), 'Solstice')
  assert.equal(conversationTitle('Ch ch', ['Changes to cloud computing']), 'Changes to cloud computing')
})

test('Paraphrased earthquake reports form a chronological event independent of input order', () => {
  const a = report('Earthquake strikes Tokyo', 'A')
  const b = { ...report('Tremor rattles Tokyo', 'B'), published: now }
  const rows = [b, a, { ...a, url: a.url + '?utm_source=test' }]
  const result = events(rows)
  assert.deepEqual(result, events(rows.reverse()))
  assert.equal(result.length, 1)
  assert.deepEqual(result[0].reports, [a, b])
  assert.equal(result[0].publishers, 2)
  assert.equal(result[0].lead, b)
})

test('Place, incident type and time separate events and replay excludes later evidence', () => {
  const a = report('Tokyo earthquake damages homes', 'A')
  assert.equal(
    events([
      a,
      report('Osaka earthquake damages homes', 'B', 'Osaka'),
      report('Tokyo explosion damages homes', 'C'),
      { ...a, url: 'older', published: now - 55 * hour },
      { ...a, url: 'future', seen: now + 1 },
    ]).length,
    4,
  )
})

test('Country volume includes events beyond the five initial slots', () => {
  assert.equal(
    events(['Storm', 'Rescue', 'Election', 'Discovery', 'Quake', 'Protest'].map((t) => report(t, t)))
      .length,
    6,
  )
})
