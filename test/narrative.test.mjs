import test from 'node:test'
import assert from 'node:assert/strict'
import { narratives } from '../src/narratives.ts'
const story = (
  title,
  i,
  source = ['BBC World', 'Guardian World', 'Hacker News'][i],
  url = 'https://news' + i + '.example/item',
) => ({ title, published: i, source, url })
const pair = (a, b) => narratives([story(a, 0), story(b, 1)], 1)
test('matching claims compare subject, predicate and object across feeds', () => {
  const result = pair('The Senate approves the climate bill', 'Senate passes climate bill')
  assert.ok(result.agreement)
  assert.equal(result.opposition, undefined)
  assert.equal(pair('Senate approves tax bill', 'House approves tax bill').agreement, undefined)
})
test('opposing headlines require comparable claims', () => {
  for (const [a, b] of [
    ['Senate passes the bill', 'Senate rejects the bill'],
    ['Model improves accuracy', 'Model does not improve accuracy'],
    ['Tool can run locally', 'Tool cannot run locally'],
    ['Study confirms contamination', 'Study denies contamination'],
  ]) {
    const result = pair(a, b)
    assert.ok(result.opposition, a)
    assert.equal(result.agreement, undefined)
  }
})
test('different angles, questions and hedging cannot establish a dispute', () => {
  for (const b of [
    'Senate rejects other bill',
    'Senate rejects climate bill?',
    'Senate may reject climate bill',
    'Senate rejects climate bill after protests',
    'Protesters oppose climate bill',
    'House rejects climate bill',
  ]) {
    const result = pair('Senate passes climate bill', b)
    assert.equal(result.opposition, undefined)
    assert.ok(result.common)
  }
  assert.equal(pair('Policy does not increase costs', 'Policy lowers costs').opposition, undefined)
})
test('reposts and repeat publishers are not corroboration', () => {
  const a = story('Senate passes climate bill', 0)
  for (const b of [
    story(a.title, 1),
    story('Senate approves climate bill', 1, 'Guardian World', a.url + '?utm_medium=rss'),
    story('Senate approves climate bill', 1, 'Guardian World', a.url + '/copy'),
    story('Senate approves climate bill', 1, a.source),
  ]) {
    assert.equal(narratives([a, b], 1).agreement, undefined)
  }
  assert.equal(narratives([a, story(a.title, 1)], 1).path.length, 1)
})
test('framing is chronological and excludes unseen replay events', () => {
  const posts = [
    story('Families protest climate bill', 2),
    story('Senate debates climate bill', 0),
    story('Costs of climate bill', 1),
  ]
  const early = narratives(posts, 1)
  assert.deepEqual(
    early.path.map((e) => e.post.published),
    [0, 1],
  )
  assert.deepEqual(
    early.shifts[0].fresh.map((c) => c.label),
    ['Money'],
  )
  assert.equal(early.profiles.length, 2)
  const full = narratives(posts, 2)
  assert.equal(full.shifts.length, 2)
  assert.equal(full.profiles[2].counts.find((c) => c.label === 'Human impact').example, posts[0])
  assert.equal(narratives([], 0).path.length, 0)
})
test('same action with overlapping details is weaker than full agreement', () => {
  const a = 'US Senate passes export-control bill amid concerns'
  const b = 'US Senate passes chip export controls amid scandal'
  const r = pair(a, b)
  assert.ok(r.sharedEvent)
  assert.equal(r.agreement, undefined)
  assert.equal(pair(a, b.replace('passes', 'may pass')).sharedEvent, undefined)
  assert.equal(pair(a, b.replace('Senate', 'House')).sharedEvent, undefined)
  assert.ok(pair('The update is safe', 'Update is unsafe').opposition)
})
