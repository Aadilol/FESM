import { test } from 'node:test'
import assert from 'node:assert/strict'
import { balancedSample } from '../server/sample.ts'
import { balancedRail } from '../src/news.ts'

const rows = (source, n) => Array.from({ length: n }, (_, i) => ({ source, url: source + '/' + i }))
test('Discovery rotates communities, then feeds, preserving input order', () => {
  const all = [...rows('DEV', 100), ...rows('GitHub', 20), ...rows('BBC World', 10)]
  const chosen = balancedSample(all, 8)
  assert.deepEqual(
    chosen.map((p) => p.source),
    ['DEV', 'DEV', 'GitHub', 'GitHub', ...Array(4).fill('BBC World')],
  )
  assert.deepEqual(chosen, balancedSample(all, 8))
  assert.deepEqual(
    chosen,
    all.filter((p) => chosen.includes(p)),
  )
})
test('Thin communities give unused capacity back without duplicates', () => {
  const all = [...rows('DEV', 100), ...rows('NASA', 1)]
  const chosen = balancedSample(all, 25)
  assert.equal(new Set(chosen).size, 25)
  assert.ok(chosen.includes(all.at(-1)))
  assert.deepEqual(balancedSample(all, 200), all)
})
const event = (score, source, category) => [{ score, lead: { source, category } }]
test('Visible rail preserves the lead and favours variety for close scores', () => {
  const stories = new Map([
    [1, event(80, 'BBC Asia', 'Politics')],
    [2, event(78, 'BBC Europe', 'Politics')],
    [3, event(72, 'CNA', 'Science')],
    [4, event(99, 'WHO', 'Health')],
  ])
  assert.deepEqual(balancedRail([1, 2, 3], stories, 3), [1, 3, 2])
  assert.deepEqual(balancedRail([1, 2, 3], stories, 1), [1])
  assert.deepEqual([...stories.keys()], [1, 2, 3, 4])
})
test('Variety never displaces a story more than ten points ahead', () => {
  const stories = new Map([
    [1, event(80, 'BBC Asia', 'Politics')],
    [2, event(78, 'BBC Europe', 'Politics')],
    [3, event(67, 'CNA', 'Science')],
  ])
  assert.deepEqual(balancedRail([1, 2, 3], stories, 2), [1, 2])
})
