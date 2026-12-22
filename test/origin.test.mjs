import assert from 'node:assert/strict'
import { test } from 'node:test'
import { traceOrigin, sharedPosts, elapsed } from '../src/origin.ts'
const post = (published, url, source = 'DEV') => ({ title: 'Solar flare', source, url, published })
const a = post(1, 'https://dev.to/a/solar')
const b = post(2, 'https://dev.to/b/storm')
const c = {
  ...post(3, 'http://www.dev.to/a/solar/', 'Hacker News'),
  discussion: 'https://news.ycombinator.com/item?id=3',
}
const group = (stories, key = 'flare') => ({ key, stories, name: 'Solar flare' })
const frame = (asOf, g, shared = []) => ({ asOf, discovery: { groups: [g] }, kind: 'recorded', shared })

test('earliest publication can precede first group detection and old members stay in the trace', () => {
  const old = group([b, a]),
    current = group([b, c])
  const events = traceOrigin(current, [frame(4, old), frame(5, current)], frame(6, current))
  assert.deepEqual(
    events.map((e) => e.post.published),
    [1, 2, 3],
  )
  assert.equal(events[0].seen, 4)
  assert.equal(events[2].seen, 5)
  assert.equal(events[2].post.discussion, c.discussion)
  assert.deepEqual(
    events.map((e) => e.firstFeed),
    [true, false, true],
  )
  assert.deepEqual(
    events.map((e) => e.linked),
    [2, -1, 0],
  )
})
test('shared URLs are retained across sources even when ranking removes the duplicate', () => {
  const g = group([a, b])
  const shared = sharedPosts([a, b, c, post(1, 'https://other.org/')], [g])
  assert.equal(shared.length, 2)
  const trace = traceOrigin(g, [], frame(4, g, shared))
  assert.equal(trace.length, 3)
  assert.equal(trace[2].linked, 0)
  assert.equal(trace[1].linked, -1)
  assert.equal(trace[0].publisher, 'dev.to/a')
})
test('cutoff excludes future snapshots, future shares and equal labels with different keys', () => {
  const g = group([b])
  const trace = traceOrigin(
    g,
    [frame(1, group([a], 'another')), frame(4, group([a, b, c]))],
    frame(2, g, [a, c]),
  )
  assert.deepEqual(
    trace.map((e) => e.post),
    [b],
  )
  assert.equal(trace[0].seen, undefined)
  assert.deepEqual(traceOrigin(group([]), [], frame(1, group([]))), [])
})
test('ties share the first timestamp and do not imply cross-posting', () => {
  const trace = traceOrigin(group([b, { ...a, published: 2 }]), [], frame(3, group([])))
  assert.ok(trace.every((e) => e.firstFeed && e.elapsed === 0 && e.linked === -1))
  assert.equal(elapsed(90060000), '1d 1h 1m')
})
