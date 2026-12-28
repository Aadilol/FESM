import { test } from 'node:test'
import assert from 'node:assert/strict'
import { headlineIndex, splitHeadlines } from '../src/news.ts'

function story(title, score, published) {
  const lead = { title, url: 'https://example.org/' + title, published }
  return { lead, reports: [lead], score }
}
test('Global rankings stay worldwide when visible events change', () => {
  const a = story('A', 90, 1),
    b = story('B', 70, 3),
    c = story('C', 40, 4)
  const news = new Map([
    [1, [a, b]],
    [2, [c]],
  ])
  const index = headlineIndex(news, false)
  assert.deepEqual(
    splitHeadlines(index, [a], 1).headlines.map((r) => r.event),
    [a, b, c],
  )
  assert.deepEqual(
    splitHeadlines(index, [c], 1).headlines.map((r) => r.event),
    [a, b, c],
  )
  assert.deepEqual(
    index.map((r) => r.event),
    [a, b, c],
  )
})
test('Latest uses the newest report without changing the original lead', () => {
  const a = story('First', 60, 1),
    b = story('Second', 70, 3)
  a.reports.push(story('Update', 0, 5).lead)
  const news = new Map([[1, [b, a]]])
  assert.equal(headlineIndex(news, true)[0].report.title, 'Update')
  assert.equal(headlineIndex(news, false)[0].report.title, 'Second')
  assert.equal(a.lead.title, 'First')
})
test('Pinned, cross-border and syndicated stories stay deduplicated within each panel', () => {
  const a = story('Storm in A', 90, 1),
    b = story('Storm in B', 70, 3),
    c = story('Elsewhere', 50, 4),
    d = story('Elsewhere!', 45, 2),
    e = story('Other', 40, 5)
  a.shared = b.shared = { reports: [a.lead, b.lead] }
  const index = headlineIndex(
    new Map([
      [1, [a]],
      [2, [b]],
      [3, [c, d, e]],
    ]),
    false,
  )
  const { cards, headlines, inView } = splitHeadlines(index, [b, a, c, e], 2)
  assert.deepEqual(cards, [b, c])
  assert.deepEqual(
    headlines.map((r) => r.event),
    [a, c, e],
  )
  assert.deepEqual([...inView], [a,c])
  assert.equal(splitHeadlines(index, [], 2).headlines.length, 3)
})
