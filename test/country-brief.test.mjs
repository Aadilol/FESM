import test from 'node:test'
import assert from 'node:assert/strict'
import { countryBrief } from '../src/countryBrief.ts'
import { newsByCountry } from '../src/news.ts'
const h = 3600000,
  at = 100 * h
function post(source, age = 1, publisherCountry = 'GB') {
  return {
    source,
    url: 'https://example.org/' + source,
    title: 'New flood damages homes in Japan',
    code: 'JP',
    place: 'Japan',
    basis: 'Headline',
    category: 'Climate',
    published: at - age * h,
    seen: at,
    publisherCountry,
  }
}
const brief = (reports) => countryBrief([...newsByCountry(reports, at, 24, 'All news').values()].flat())
test('Local and international evidence pair within an event, with unknown bases separate', () => {
  const domestic = post('Japan Times', 2, 'JP'),
    foreign = post('BBC Asia'),
    unknown = { ...post('UN News'), publisherCountry: undefined }
  const b = brief([domestic, foreign, unknown, post('BBC Europe')])
  assert.equal(b.publishers, 3)
  assert.deepEqual(b.categories, [['Climate', 1]])
  assert.deepEqual(b.paired, [[domestic, foreign]])
  assert.deepEqual(b.coverage.Unknown, [unknown])
  assert.equal(b.coverage.International.length, 2)
  assert.equal(b.emerging.length, 0)
})
test('Separate events never imply a shared perspective', () => {
  const b = brief([
    post('BBC Asia'),
    { ...post('Japan Times', 2, 'JP'), title: 'Japan election results', category: 'Politics' },
  ])
  assert.equal(b.paired.length, 0)
  assert.equal(b.categories.length, 2)
})
test('Emerging coverage needs distinct new publishers and respects replay cutoff', () => {
  const a = post('BBC Asia'),
    b = { ...post('Japan Times', 2, 'JP'), title: 'Flood damages homes in Japan today' }
  assert.equal(brief([a, b]).emerging.length, 1)
  assert.equal(brief([a, { ...b, seen: at + 1 }]).emerging.length, 0)
  assert.equal(brief([a, { ...b, published: at - 4 * h }]).emerging.length, 0)
})
