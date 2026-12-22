import { test } from 'node:test'
import assert from 'node:assert/strict'
import { locate, cityCountry } from '../server/events.ts'
import { parseRegional } from '../server/regional.ts'
import { newsByCountry } from '../src/news.ts'
const now = Date.UTC(2026, 1, 3)
test('Regional images survive parsing and geographic attribution', () => {
  const rss = (media) =>
    '<rss><channel><item><title>Floods in Canada</title><link>https://example.org/story</link><pubDate>' +
    new Date(now).toUTCString() +
    '</pubDate>' +
    media +
    '</item></channel></rss>'
  const image = (media) => locate(parseRegional('CBC Canada', rss(media), now)[0]).image
  assert.equal(
    image('<media:thumbnail url="https://example.org/photo.jpg"/>'),
    'https://example.org/photo.jpg',
  )
  assert.equal(image('<enclosure type="image/jpeg" url="/photo.jpg"/>'), 'https://example.org/photo.jpg')
  assert.equal(
    image('<description><![CDATA[<img src="/local.jpg">]]></description>'),
    'https://example.org/local.jpg',
  )
  assert.equal(
    image(
      '<media:content medium="video" url="https://example.org/video.mp4"/><media:thumbnail width="1" url="/pixel.gif"/>',
    ),
    undefined,
  )
  assert.equal(image('<enclosure url="javascript:alert(1)"/>'), undefined)
})
test('Specific news subjects take precedence over incidental keywords', () => {
  assert.equal(news('Thailand finds migrants after discovery of traffickers camp').category, 'World')
  assert.equal(news('Bomb threat at hospital in Canada').category, 'World')
  assert.equal(news('Employment in Denmark sees biggest drop since pandemic').category, 'Economy')
})
test('Event venue, publisher and other countries have distinct roles', () => {
  const r = news('Japan beat France in final', 'BBC Sport', 'The match took place in Sydney.')
  assert.equal(r.code, 'AU')
  assert.equal(r.publisherCountry, 'GB')
  assert.equal(r.confidence, 'High')
  assert.deepEqual(r.affected, [])
})
test('Reported spillover carries evidence while forecasts do not', () => {
  const title = 'Floods in India'
  const line = 'Flood waters also affected Bangladesh.'
  const r = news(title, 'BBC Asia', line)
  assert.equal(r.code, 'IN')
  assert.deepEqual(r.affected, [{ code: 'BD', evidence: line }])
  assert.deepEqual(news(title, 'BBC Asia', 'Floods could spread to Bangladesh.').affected, [])
  assert.equal(news('Floods in India also hit Bangladesh').code, 'IN')
})
test('Currency amounts are not event locations', () => {
  assert.notEqual(news('Export sales hit US$1.28 billion', 'BBC Science')?.code, 'US')
})
test('High confidence filters evidence before grouping and ranking', () => {
  const strong = news('Election results in Brazil')
  const weak = news('Brazil election results', 'France 24')
  assert.equal(weak.confidence, 'Limited')
  const map = newsByCountry([strong, weak], now, 24, 'All news', false, true)
  assert.deepEqual(
    [...map.values()].flat().flatMap((s) => s.reports),
    [strong],
  )
})
const news = (title, source = 'BBC Asia', summary = '') =>
  locate({
    title,
    source,
    summary,
    url: 'https://example.com/' + source,
    published: now - 1000,
    seen: now,
  })
test('GeoNames city evidence overrides publisher and visiting country', () => {
  assert.equal(cityCountry('Eindhoven'), 'NL')
  const item = news('Japan announces research agreement in Eindhoven', 'ABC Australia')
  assert.equal(item.code, 'NL')
  assert.match(item.basis, /GeoNames/)
  assert.equal(news('A new fossil discovered near Bengaluru', 'BBC Science').code, 'IN')
  assert.equal(news('A scientific discovery', 'BBC Science'), undefined)
})
test('City zoom only receives coordinates for explicit city matches', () => {
  const [lon, lat] = news('Research breakthrough in Bengaluru', 'BBC Science').cityPoint
  assert.ok(lon > 77 && lon < 78 && lat > 12 && lat < 14)
  assert.equal(news('Research breakthrough in India', 'BBC Science').cityPoint, undefined)
})
test('Sports require evidence of where the match took place', () => {
  assert.equal(news('Japan beat France in final', 'BBC Sport'), undefined)
  assert.equal(
    news('Japan beat France in final', 'BBC Sport', 'The match took place in Sydney.').code,
    'AU',
  )
  assert.equal(news('India wins cricket final in Dubai', 'BBC Sport').code, 'AE')
})
test('Ambiguous places, roundups and conflicts stay off the map', () => {
  assert.equal(news('Election in Georgia'), undefined)
  assert.equal(news('Election in France and Canada'), undefined)
  assert.equal(news('Floods in India and in Japan'), undefined)
  assert.equal(news('Opinion: election in Japan'), undefined)
  assert.equal(news('How to use a software library in India'), undefined)
})
test('WHO bulletins use their reported location and public article link', () => {
  const items = parseRegional(
    'WHO',
    JSON.stringify({
      value: [
        {
          Title: 'Nipah virus infection - India',
          UrlName: '2026-DON01',
          PublicationDate: new Date(now).toISOString(),
        },
      ],
    }),
    now,
  )
  const report = locate(items[0])
  assert.equal(report.category, 'Health')
  assert.equal(report.code, 'IN')
  assert.match(report.url, /disease-outbreak-news\/item\/2026-DON01$/)
})
test('News groups related headlines and counts a publisher once across regional feeds', () => {
  const items = ['BBC Asia', 'BBC Health', 'CNA'].map((s) => news('New outbreak reported in India', s))
  const [first] = [...newsByCountry(items, now, 24, 'All news').values()][0]
  assert.equal(first.publishers, 2)
  assert.equal(first.reports.length, 3)
  assert.equal(first.significant, true)
  assert.equal(newsByCountry(items, now, 24, 'Sport').size, 0)
  assert.equal(newsByCountry(items, now - 1, 24, 'All news').size, 0)
  assert.equal(newsByCountry(items, now + 3600000, 1, 'All news').size, 0)
})
test('Regional RSS removes tracking, skips future reports and rejects embedded entities', () => {
  const rss = (date) =>
    '<rss><channel><item><title>Floods &amp; storms in Canada</title><link>https://example.com/story?utm_source=test</link><pubDate>' +
    date +
    '</pubDate></item></channel></rss>'
  const [item] = parseRegional('CBC Canada', rss(new Date(now).toUTCString()), now)
  assert.equal(item.title, 'Floods & storms in Canada')
  assert.equal(item.url, 'https://example.com/story')
  assert.equal(parseRegional('CBC Canada', rss(new Date(now + 5000).toUTCString()), now).length, 0)
  assert.throws(() => parseRegional('CBC Canada', '<!DOCTYPE rss>', now))
})
test('Publisher country cannot supply or override an event location', () => {
  assert.equal(news('Parliament approves election rules', 'Agência Brasil'), undefined)
  const local = news('Election results in Brazil', 'Agência Brasil')
  const foreign = news('Election results in Colombia', 'Agência Brasil')
  assert.equal(local.local, true)
  assert.equal(foreign.code, 'CO')
  assert.equal(foreign.local, false)
  assert.equal(newsByCountry([foreign, local], now, 24, 'All news', true).size, 1)
  assert.equal(newsByCountry([foreign, local], now, 24, 'All news').size, 2)
})
test('English editions check the text even when feed metadata is inconsistent', () => {
  const rss = (title) =>
    '<rss><channel><language>et</language><item><title>' +
    title +
    '</title><link>https://example.org/article</link><pubDate>' +
    new Date(now).toUTCString() +
    '</pubDate></item></channel></rss>'
  assert.equal(parseRegional('ERR News', rss('Parliament passes the new law in Estonia'), now).length, 1)
  assert.equal(
    parseRegional('ERR News', rss('El presidente presenta una propuesta para el país'), now).length,
    0,
  )
  assert.equal(parseRegional('ERR News', rss('新しい法律が可決されました'), now).length, 0)
})
test('Island countries have map anchors and cross-region roundups stay off the map', () => {
  const items = [
    news('Medical emergency in Malta', 'Times of Malta'),
    news('Flood warnings in Tonga', 'RNZ Pacific'),
  ]
  assert.equal(newsByCountry(items, now, 24, 'All news').size, 2)
  assert.equal(news('New travel law in Hong Kong and Macao', 'The Astana Times'), undefined)
  assert.equal(news('President of Moldova congratulates visiting leader', 'AzerNews'), undefined)
})
test('Regional editions from one publisher count once', () => {
  const group = newsByCountry(
    ['RNZ', 'RNZ Pacific'].map((s) => news('Major storm in Fiji', s)),
    now,
    24,
    'Climate',
  )
  assert.equal([...group.values()][0][0].publishers, 1)
})
