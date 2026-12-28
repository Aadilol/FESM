import assert from 'node:assert/strict'
import { test } from 'node:test'
import { searchIndex, searchResults } from '../src/search.ts'

const data = { asOf: 100, clusters: [], discovery: { groups: [] } }
const report = {
  code: 'UA', place: 'Kyiv', cityPoint: [30.5, 50.4], category: 'World',
  source: 'Ukrinform', title: 'Kyiv reports a new development',
  published: 90, seen: 94, eventId: 'kyiv', url: 'https://example.com/kyiv',
}
test('search prioritizes an exact place and excludes stories first seen after the replay cutoff', () => {
  const index = searchIndex(data, [report, {
    ...report, eventId: 'later', title: 'Kyiv later coverage', seen: 101,
  }], [])
  const results = searchResults(index, 'Kyiv').flatMap(([, group]) => group)
  assert.equal(results[0].destination.kind, 'city')
  assert.equal(results.filter(r => r.destination.kind === 'story').length, 1)
  assert.equal(searchResults(index, 'South Korea')[0][1][0].destination.kind, 'country')
})

test('publisher results stay scoped and category search accepts the public label', () => {
  const index = searchIndex(data, [report, {
    ...report, source: 'CNA Asia', title: 'Elsewhere', eventId: 'elsewhere',
  }], [])
  assert.deepEqual(searchResults(index, '', 'Ukrinform').flatMap(([, group]) => group.map(r => r.title)),
    [report.title])
  const category = searchResults(index, 'conflict safety')[0][1][0]
  assert.equal(category.title, 'Conflict & safety')
  assert.deepEqual(category.destination, { kind:'category', category:'World' })
})
