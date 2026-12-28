import { test } from 'node:test'
import assert from 'node:assert/strict'
import { background } from '../server/background.ts'
import { detect, emerging, firstSignal } from '../src/emerging.ts'
import { hour } from '../src/history.ts'
const now = Date.UTC(2026, 11, 21)
function post(id, age = 1, owner = id, source = 'DEV') {
  return {
    title: 'Research ' + id,
    url: 'https://dev.to/' + owner + '/' + id,
    published: now - age * hour,
    source,
  }
}
function group(...stories) {
  return { stories, key: 'topic' }
}
function snapshot(g, time = now, history = Array(24).fill(12)) {
  return {
    asOf: time,
    kind: 'recorded',
    clusters: [{ history }],
    discovery: { asOf: time, groups: [g] },
  }
}
const a = post(1),
  b = post(2),
  c = post(3)
const burst = group(a, b, c)
test('a new multi-publisher topic starts on early watch and stays early on one feed', () => {
  assert.equal(detect(group(a, b), snapshot(burst)).strong, false)
  const signal = detect(burst, snapshot(burst))
  assert.equal(signal.strong, false)
  assert.equal(signal.baseline, 0)
  assert.equal(signal.feeds, 1)
  assert.equal(detect(burst, snapshot(burst, now, Array(24).fill(0))).strong, false)
})
test('deduplicates normalized links and titles, suppresses one publisher and stale or future events', () => {
  for (const other of [
    post(2, 1, 1),
    post(2, -1),
    post(2, 2),
    { ...b, title: a.title.toUpperCase() },
    { ...b, url: a.url + '/' },
  ]) {
    assert.equal(detect(group(a, other), snapshot(burst)), undefined)
  }
  const stale = snapshot(burst)
  stale.discovery.asOf -= hour
  assert.deepEqual(emerging(stale), [])
})
test('flat traffic, common topics, and growth explained by a feed-wide spike stay out', () => {
  assert.equal(detect(group(a, b, post(3, 2), post(4, 3)), snapshot(burst)), undefined)
  assert.equal(detect({ ...burst, background: Array(12).fill(2) }, snapshot(burst)), undefined)
  const sample = group(a, b, c, post(4, 5), post(5, 6))
  const history = Array(22).fill(1).concat([12, 12])
  assert.equal(detect(sample, snapshot(sample, now, history)), undefined)
})
test('semantic baseline counts older neighbors outside the group exactly once per input', () => {
  const points = [a, b, c, post(4, 2), post(5, 24), post(6, -1), post(7, 8)].map((p, i) => ({
    post: p,
    vector: new Float32Array(i === 6 ? [0, 1] : [1, 0]),
  }))
  const g = group(a, b, c)
  background([g], points, now)
  assert.equal(g.background[10], 1)
  assert.equal(
    g.background.reduce((a, b) => a + b),
    1,
  )
  assert.equal(detect(g, snapshot(g)).recent, 3)
})
test('first qualifying frame honors replay cutoffs, feed filters and early versus emerging', () => {
  const cross = group(a, b, { ...c, source: 'Hacker News' })
  const frames = [
    snapshot(group(a, b), now - 3000),
    snapshot(burst, now - 2000),
    snapshot(cross, now - 1000),
  ]
  const signal = detect(cross, snapshot(cross))
  assert.equal(signal.strong, true)
  assert.equal(firstSignal(signal, frames, now).frame, frames[2])
  assert.equal(firstSignal(signal, frames, now, true).frame, frames[2])
  assert.equal(firstSignal(signal, frames, now - 2000, true), undefined)
})
test('near duplicates on one account do not promote an early signal', () => {
  const g = group(
    { ...a, title: 'Introducing the new blue tool today' },
    { ...post(8, 1, 1), title: 'Introducing the new blue tool today again' },
    { ...b, source: 'Hacker News' },
  )
  assert.equal(detect(g, snapshot(g)).recent, 2)
  assert.equal(detect(g, snapshot(g)).strong, false)
})

test('news signals use independent publisher growth and exclude reports seen after replay time', async () => {
  const { emergingNews } = await import('../src/emerging.ts')
  const base = { code:'JP', place:'Japan', basis:'Headline', category:'Climate', seen:now, published:now - hour }
  const reports = [
    { ...base, source:'BBC Asia', url:'https://example.net/one', title:'Flood damages homes in Japan after river overflow' },
    { ...base, source:'Japan Times', url:'https://example.net/two', title:'Flood damages homes in Japan as evacuations begin' },
    { ...base, source:'France 24', url:'https://example.net/three', title:'Flood damages homes in Japan following heavy rains' },
  ]
  const [strong] = emergingNews(reports, now)
  assert.equal(strong.strong, true)
  assert.equal(strong.recent, 3)
  const [early] = emergingNews(reports.map((r, i) => i === 2 ? {...r, seen:now+1} : r), now)
  assert.equal(early.strong, false)
  assert.equal(early.recent, 2)
  assert.deepEqual(emergingNews(reports.map(r => ({...r, title:reports[0].title})), now), [])
})

test('Emerging uses readable recent headlines in place of generic conversation names', async () => {
  const { representativeTitle } = await import('../src/emerging.ts')
  const story = { ...a, title:'New export controls apply to AI chips' }
  const caption = { ...b, source:'Bluesky', title:'Good morning #news' }
  assert.equal(representativeTitle({name:'Export List'}, [caption, story]), story.title)
})
