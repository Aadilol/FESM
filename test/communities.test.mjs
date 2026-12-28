import test from 'node:test'
import assert from 'node:assert/strict'
import { platforms } from '../src/topics.ts'
import { sections, summarize, compare } from '../src/communities.ts'
import { pack, unpack } from '../src/history.ts'
import { parseFeed } from '../server/feeds.ts'
const now = Date.now()
const post = (source, id = 0, published = now) => ({
  source,
  title: 'Story ' + id,
  url: 'https://example.org/' + id,
  published,
})
const group = { stories: [post('DEV'), post('BBC World'), post('Bluesky', 2, now + 1)] }
const rows = [...group.stories, post('GitHub'), post('DEV', 1), post('DEV', 3, now - 86400000)].map(
  (post, i) => ({ post, id: i === 4 ? 1 : 0 }),
)
const coverage = summarize(rows, now)
const data = { asOf: now, coverage, clusters: [], discovery: { groups: [group] } }
test('all feeds mapped, repeats deduped separately, exact windows and normalized shares', () => {
  assert.deepEqual(Object.keys(sections).sort(), [...platforms].sort())
  const v = compare(data, 'Developers', 'News')
  assert.deepEqual(
    v.sides.map((c) => c.total),
    [2, 1],
  )
  assert.deepEqual(v.rows.find((r) => r.id === 0).shares, [0.5, 1])
  assert.equal(v.links.length, 1)
  assert.equal(compare(data, 'Social', 'News').links.length, 0)
})
test('community evidence survives archive compression and legacy frames use available samples', () => {
  const a = pack([data, data], 0)
  assert.deepEqual(unpack(a)[1].coverage, coverage)
  assert.equal(compare({ ...data, coverage: undefined }, 'Social', 'News').rows.length, 0)
})
test('sensitive and non-public statuses and labeled posts stay out', () => {
  for (const p of [{ sensitive: true }, { visibility: 'private' }, { language: 'de' }])
    assert.throws(() =>
      parseFeed(
        'Mastodon',
        JSON.stringify([
          {
            language: 'en',
            visibility: 'public',
            content: 'Hello',
            created_at: new Date(now),
            url: 'https://example.org',
            ...p,
          },
        ]),
        now,
      ),
    )
  assert.throws(() =>
    parseFeed(
      'Bluesky',
      JSON.stringify({
        feed: [
          {
            post: {
              uri: 'at://did:plc:test/app.bsky.feed.post/id',
              labels: [{}],
              record: { langs: ['en'], text: 'Example', createdAt: new Date(now) },
            },
          },
        ],
      }),
      now,
    ),
  )
})

test('comparison uses count order and skips percentage highlights when either sample is sparse', () => {
  const sample = (name, counts) => ({name, counts, examples: [], sources: {}})
  const snapshot = {...data, coverage:[sample('Developers', [18, 2]), sample('News', [0, 1])]}
  const counts = compare(snapshot, 'Developers', 'News')
  assert.equal(counts.sample, 'counts')
  assert.equal(counts.highlight, undefined)
  assert.deepEqual(counts.rows[0].counts, [18, 0])
  const limited = compare({...snapshot, coverage:[sample('Developers', [29]), sample('News', [0, 10])]}, 'Developers', 'News')
  assert.equal(limited.sample, 'limited')
  assert.equal(limited.highlight, undefined)
  const full = compare({...snapshot, coverage:[sample('Developers', [30]), sample('News', [0, 30])]}, 'Developers', 'News')
  assert.equal(full.sample, 'full')
  assert.ok(full.highlight)
})
