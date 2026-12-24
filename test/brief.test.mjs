import test from 'node:test'
import assert from 'node:assert/strict'
import { analyze, digest } from '../src/brief.ts'
import { parseFeed } from '../server/feeds.ts'
import { hour } from '../src/history.ts'
const now = Date.now()
const post = (n, title, source = 'BBC World') => ({
  published: now - n * hour,
  url: 'https://outlet' + n + '.example/article',
  source,
  title,
})
const stories = [
  post(6, 'Senate passes bill'),
  post(1, 'US Senate passes legislation', 'Guardian World'),
  post(0, 'US Senate passes second bill', 'Al Jazeera'),
]
test('brief windows exclude future posts, repeats and material outside the day', () => {
  const result = analyze(
    {
      stories: [
        ...stories,
        post(-1, 'Tomorrow'),
        post(24, 'Yesterday'),
        post(4, stories[0].title),
        post(1, 'Updated title'),
      ],
    },
    now,
  )
  assert.equal(result.posts.length, 3)
  assert.equal(result.prior.length, 1)
  assert.equal(result.recent.length, 2)
  assert.equal(result.joined.length, 2)
  assert.equal(result.angle, undefined)
})
test('new phrases require multiple publishers and fresh vocabulary', () => {
  const newer = [post(1, 'Tax reform debated'), post(2, 'Tax reform approved')]
  const b = analyze(
    {
      stories: [
        stories[0],
        ...newer,
        post(11, 'Local debate'),
        post(7, 'Local debate continues'),
        post(12, 'Local debate begins'),
      ],
    },
    now,
  )
  assert.equal(b.angle.phrase, 'Tax reform')
  assert.equal(b.angle.refs.length, 2)
  assert.equal(b.prior.length, 3)
})
test('digest ranks up to ten, preserves selection order and includes external requests', () => {
  const groups = Array.from({ length: 12 }, (_, key) => ({ key: String(key), stories, anchor: key }))
  const sample = {asOf:now, discovery:{groups}}
  const keys = key => digest(sample,key).map(b=>b.group.key)
  assert.equal(new Set(keys()).size,10)
  assert.deepEqual(keys('7'),keys())
  assert.equal(keys('11').at(-1),'11')
  assert.equal(digest({asOf:now, discovery:{groups:groups.slice(0,3)}}).length,3)
})
test('RSS descriptions retain a short attributed sentence and reject unknown thumbnail hosts', () => {
  const item =
    '<item><title>News</title><description><![CDATA[<p>Researchers shared their results in a public meeting. More details here.</p>]]></description><link>https://example.org/news</link><pubDate>' +
    new Date(now).toUTCString() +
    '</pubDate><media:thumbnail url="https://ichef.bbci.co.uk/test.jpg"/></item>'
  const [first, second] = parseFeed(
    'BBC World',
    '<rss><channel>' + item + item.replace('ichef.bbci.co.uk', 'unknown.example') + '</channel></rss>',
    now,
  )
  assert.equal(first.image, 'https://ichef.bbci.co.uk/test.jpg')
  assert.equal(first.excerpt, 'Researchers shared their results in a public meeting.')
  assert.equal(second.image, undefined)
})
