import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { parseFeed, FeedError } from '../server/feeds.ts'
import { rank, HOUR, retention, classify } from '../server/ranking.ts'
import { createStore } from '../server/store.ts'
import { topics, platforms } from '../src/topics.ts'

const now = Date.parse('2026-12-15T12:00:00Z')
const date = new Date(now - 1000).toISOString()

function story(n, hours = 0.5) {
  return {
    title: 'AI agents ' + n,
    source: 'DEV',
    tags: '',
    published: now - hours * HOUR,
    url: 'https://dev.to/test/' + n,
  }
}

test('all adapters read titles, timestamps, platform names and links', () => {
  const examples = {
    'Hacker News': JSON.stringify({ hits: [{ objectID: '123', title: 'AI agents', created_at: date }] }),
    DEV: JSON.stringify([
      { title: 'AI agents', published_at: date, url: 'https://dev.to/post', tag_list: ['ai', 'coding'] },
    ]),
    GitHub: JSON.stringify({
      items: [
        {
          full_name: 'org/project',
          html_url: 'https://github.com/org/project',
          created_at: date,
          description: 'AI agents',
        },
      ],
    }),
    NASA:
      '<rss><channel><item><title><![CDATA[AI agents]]></title><pubDate>' +
      date +
      '</pubDate><link>https://www.nasa.gov/news/</link></item></channel></rss>',
    arXiv:
      '<feed><entry><id>http://arxiv.org/abs/2612.12345v2</id><title>AI agents</title><published>' +
      date +
      '</published><category term="cs.RO"/></entry></feed>',
  }
  examples.Mastodon = JSON.stringify([
    {
      visibility: 'public',
      language: 'en',
      content: '<p>AI agents</p>',
      url: 'https://example.org/1',
      created_at: date,
    },
  ])
  examples.Bluesky = JSON.stringify({
    feed: [
      {
        post: {
          uri: 'at://did:plc:test/app.bsky.feed.post/id',
          record: { langs: ['en'], text: 'AI agents', createdAt: date },
        },
      },
    ],
  })
  examples['YouTube News'] = examples['YouTube Science'] =
    '<feed><entry><yt:videoId>12345678901</yt:videoId><title>AI agents</title><published>' +
    date +
    '</published></entry></feed>'
  for (const source of platforms) {
    const [post] = parseFeed(source, examples[source] ?? examples.NASA, now)
    assert.match(post.title, /AI agents/)
    assert.equal(post.source, source)
    assert.equal(post.published, now - 1000)
    assert.match(post.url, /^https:/)
    if (source === 'arXiv') assert.equal(topics[classify(post)].name, 'Robotics')
    if (source === 'Hacker News') assert.equal(post.url, 'https://news.ycombinator.com/item?id=123')
  }
})

test('bad links, malformed responses and invalid dates do not become posts', () => {
  const valid = { published_at: date, title: 'Valid', url: 'https://dev.to/p?utm_source=a&b=c#z' }
  const raw = JSON.stringify([
    valid,
    { ...valid, url: 'javascript:bad' },
    { ...valid, published_at: 'junk' },
    { ...valid, url: 'https://user:pass@example.com/' },
  ])
  const rows = parseFeed('DEV', raw, now)
  assert.equal(rows.length, 1)
  assert.equal(rows[0].url, 'https://dev.to/p?b=c')
  assert.throws(() => parseFeed('NASA', '<!DOCTYPE test><rss></rss>', now))
  assert.throws(() => parseFeed('DEV', '[]', now))
  assert.throws(() => parseFeed('GitHub', 'not JSON', now))
})

test('matching titles and canonical links count once across feeds', () => {
  const first = story(1)
  const other = { ...story(2), source: 'GitHub', title: 'AI AGENTS 1' }
  const same = { ...story(3), url: first.url + '/' }
  const result = rank([first, other, same, story(4, 170), story(5, -1)], now)
  assert.equal(
    result.reduce((n, c) => n + c.count, 0),
    1,
  )
  assert.equal(result[0].change, null)
})

test('topics compare adjacent rolling hours and retain a separate weekly count', () => {
  const c = rank(
    [story(1), story(2), story(3), story(4, 1), story(5, 1.5), story(6, 2), story(7, 25)],
    now,
  )[0]
  assert.equal(c.count, 7)
  assert.equal(c.change, 50)
  assert.deepEqual(c.history.slice(-3), [1, 2, 3])
  assert.ok(c.score > rank([story(1)], now)[0].score)
  assert.equal(rank([story(1, 1)], now)[0].change, -100)
})

test('store coalesces concurrent refreshes, honors rate limits and keeps prior data on failure', async () => {
  const calls = {}
  const store = createStore(new DatabaseSync(':memory:'), async (source, t) => {
    calls[source] = (calls[source] || 0) + 1
    if (source === 'Hacker News' && t > now)
      throw new FeedError(429, new Headers({ 'retry-after': '600' }), t)
    return [{ ...story(source), source, published: t - 1000 }]
  })
  try {
    await Promise.all([store.refresh(now), store.refresh(now)])
    assert.deepEqual(Object.values(calls), Array(platforms.length).fill(1))
    await store.refresh(now + 180000)
    const snapshot = store.snapshot(now + 180000)
    const hn = snapshot.feeds.find((f) => f.name === 'Hacker News')
    assert.equal(hn.lastSuccess, now)
    assert.equal(hn.count, 1)
    assert.equal(hn.error, 'Rate limited')
    assert.equal(snapshot.feeds.find((f) => f.name === 'DEV').lastSuccess, now + 180000)
    await store.refresh(now + 380000)
    assert.equal(calls['Hacker News'], 2)
    assert.equal(store.snapshot(now + retention + HOUR).clusters[0].count, 0)
  } finally {
    await store.close()
  }
})
test('ingestion decodes nested HTML, numeric entities and smart quotes', () => {
  const [item] = parseFeed(
    'NASA',
    '<rss><channel><item><title><![CDATA[&amp;#x2018;News&#8217; &amp; &ldquo;updates&rdquo;]]></title><link>https://example.org/</link><pubDate>' +
      new Date(now).toUTCString() +
      '</pubDate></item></channel></rss>',
    now,
  )
  assert.equal(item.title, `'News' & "updates"`)
})
