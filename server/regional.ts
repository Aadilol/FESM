import { boundedText, sourceFetch, publicLink } from './source.ts'
import { editions, englishEdition } from './editions.ts'
import { XMLParser } from 'fast-xml-parser'
import { decodeHTML } from 'entities'
import type { DatabaseSync } from 'node:sqlite'
export const feeds: Record<string, string> = {
  'BBC Africa': 'https://feeds.bbci.co.uk/news/world/africa/rss.xml',
  'BBC Asia': 'https://feeds.bbci.co.uk/news/world/asia/rss.xml',
  'BBC Europe': 'https://feeds.bbci.co.uk/news/world/europe/rss.xml',
  'BBC Latin America': 'https://feeds.bbci.co.uk/news/world/latin_america/rss.xml',
  'BBC Middle East': 'https://feeds.bbci.co.uk/news/world/middle_east/rss.xml',
  'BBC North America': 'https://feeds.bbci.co.uk/news/world/us_and_canada/rss.xml',
  'BBC Sport': 'https://feeds.bbci.co.uk/sport/rss.xml',
  'BBC Science': 'https://feeds.bbci.co.uk/news/science_and_environment/rss.xml',
  'BBC Health': 'https://feeds.bbci.co.uk/news/health/rss.xml',
  'ABC Australia': 'https://www.abc.net.au/news/feed/51120/rss.xml',
  'CBC Canada': 'https://www.cbc.ca/webfeed/rss/rss-canada',
  'The Hindu': 'https://www.thehindu.com/news/national/feeder/default.rss',
  Dawn: 'https://www.dawn.com/feeds/home',
  'Punch Nigeria': 'https://punchng.com/feed/',
  'France 24': 'https://www.france24.com/en/rss',
  MercoPress: 'https://en.mercopress.com/rss',
  'Japan Times': 'https://www.japantimes.co.jp/feed/',
  WHO: 'https://www.who.int/api/news/diseaseoutbreaknews?$orderby=PublicationDate%20desc&$top=25&$select=Title,PublicationDate,UrlName',
  ScienceDaily: 'https://www.sciencedaily.com/rss/top/science.xml',
  RNZ: 'https://www.rnz.co.nz/rss/national.xml',
  'UN News': 'https://news.un.org/feed/subscribe/en/news/all/rss.xml',
  'Al Jazeera': 'https://www.aljazeera.com/xml/rss/all.xml',
  CNA: 'https://www.channelnewsasia.com/api/v1/rss-outbound-feed?_format=xml&category=6511',
  'Guardian Sport': 'https://www.theguardian.com/sport/rss',
  'Phys.org': 'https://phys.org/rss-feed/breaking/',
  'Medical Xpress': 'https://medicalxpress.com/rss-feed/',
  'Buenos Aires Herald': 'https://buenosairesherald.com/feed',
  ESPN: 'https://www.espn.com/espn/rss/news',
  ...Object.fromEntries(Object.entries(editions).map(([source, [, url]]) => [source, url])),
}
const day = 86400000
const parser = new XMLParser({
  processEntities: false,
  ignoreAttributes: false,
  parseTagValue: false,
  isArray: (n) => n === 'item',
})
const clean = (s: unknown): string =>
  s && typeof s === 'object' && '#text' in s
    ? clean(s['#text'])
    : typeof s === 'string'
      ? decodeHTML(decodeHTML(s))
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
      : ''
function photo(item: Record<string, any>, base: URL) {
  const group = item['media:group'] ?? {}
  const list = (value: any) => [value ?? []].flat()
  const media = [
    ...list(item['media:content']),
    ...list(group['media:content']),
    ...list(item.enclosure),
    ...list(item['media:thumbnail']),
    ...list(group['media:thumbnail']),
  ]
  const candidates = media
    .filter(
      (m) =>
        m &&
        (!m['@_type'] || /^image\//i.test(m['@_type'])) &&
        (!m['@_medium'] || m['@_medium'] === 'image') &&
        (!m['@_width'] || Number(m['@_width']) >= 100),
    )
    .map((m) => m['@_url'])
  for (const html of [item['content:encoded'], item.description]) {
    if (typeof html === 'string')
      candidates.push(decodeHTML(html).match(/<img\b[^>]*?\ssrc=["']([^"']+)["']/i)?.[1])
  }
  for (const raw of candidates) {
    if (typeof raw !== 'string' || !raw.trim() || raw.length > 2048) continue
    try {
      const link = new URL(decodeHTML(raw), base)
      if (
        link.protocol !== 'https:' ||
        !publicLink(link) ||
        /\.(mp4|mp3|svg|webm)$|tracking|pixel\.gif/i.test(link.pathname)
      )
        continue
      return link.href
    } catch {
      continue
    }
  }
}
export type Report = {
  image?: string
  title: string
  summary: string
  url: string
  source: string
  published: number
  seen: number
}
export function parseRegional(source: string, body: string, now: number) {
  if (/<!DOCTYPE|<!ENTITY/i.test(body)) throw Error('Unexpected format')
  const entries =
    source === 'WHO'
      ? JSON.parse(body).value.map((r: { Title: string; UrlName: string; PublicationDate: string }) => ({
          title: r.Title,
          link:
            'https://www.who.int/emergencies/disease-outbreak-news/item/' +
            encodeURIComponent(r.UrlName),
          pubDate: r.PublicationDate,
        }))
      : parser.parse(body).rss.channel.item
  const items: Report[] = []
  for (const r of entries) {
    const title = clean(r.title),
      published = Date.parse(clean(r.pubDate)),
      url = clean(r.link)
    if (
      !title ||
      !/^https?:\/\//i.test(url) ||
      !Number.isFinite(published) ||
      published > now ||
      published < now - 7 * day
    )
      continue
    const summary = clean(r.description).slice(0, 480)
    if (editions[source] && !englishEdition(title, summary)) continue
    let canonical
    try {
      canonical = new URL(url)
      if (!publicLink(canonical)) continue
    } catch {
      continue
    }
    canonical.hash = ''
    for (const k of [...canonical.searchParams.keys()])
      if (/^(utm_|at_|CMP$)/i.test(k)) canonical.searchParams.delete(k)
    items.push({
      image: photo(r, canonical),
      source,
      title: title.slice(0, 320),
      summary,
      published,
      url: canonical.href,
      seen: now,
    })
  }
  return items
}
export function regional(db: DatabaseSync) {
  db.exec(`CREATE TABLE IF NOT EXISTS regional_reports(url TEXT PRIMARY KEY,source TEXT,title TEXT,summary TEXT,published INTEGER,seen INTEGER);
 CREATE TABLE IF NOT EXISTS regional_errors(source TEXT PRIMARY KEY, error TEXT);
 CREATE TABLE IF NOT EXISTS regional_status(source TEXT PRIMARY KEY,due INTEGER,success INTEGER);`)
  if (!db.prepare("SELECT 1 FROM pragma_table_info('regional_reports') WHERE name='image'").get()) {
    db.exec('ALTER TABLE regional_reports ADD COLUMN image TEXT; UPDATE regional_status SET due=0')
  }
  const claim = db.prepare(
    'INSERT INTO regional_status VALUES(?,?,0) ON CONFLICT(source) DO UPDATE SET due=excluded.due WHERE due<=?',
  )
  const save = db.prepare(
    'INSERT INTO regional_reports(url,source,title,summary,published,seen,image) VALUES(?,?,?,?,?,?,?) ON CONFLICT(url) DO UPDATE SET image=excluded.image WHERE excluded.image IS NOT NULL AND regional_reports.source=excluded.source',
  )
  const failed = db.prepare('INSERT OR REPLACE INTO regional_errors VALUES(?,?)')
  const recovered = db.prepare('DELETE FROM regional_errors WHERE source=?')
  const done = db.prepare('UPDATE regional_status SET success=?,due=? WHERE source=?')
  let stopped = false
  let pending: Promise<void> | undefined
  async function collect(now: number) {
    db.prepare('DELETE FROM regional_reports WHERE published<?').run(now - 7 * day)
    const queue = Object.entries(feeds)
    async function worker() {
      while (!stopped && queue.length) {
        const [source, url] = queue.shift()!
        if (!claim.run(source, now + 600000, now).changes) continue
        try {
          const res = await sourceFetch(url, {
            signal: AbortSignal.timeout(14000),
            headers: { 'User-Agent': 'FESMLocal/0.2' },
          })
          if (!res.ok || !res.body) throw Error('HTTP ' + res.status)
          const reports = parseRegional(source, await boundedText(res, 4000000), now)
          for (const p of reports)
            save.run(p.url, source, p.title, p.summary, p.published, Date.now(), p.image ?? null)
          recovered.run(source)
          done.run(Date.now(), now + (editions[source] ? 1800000 : 900000), source)
        } catch (e) {
          const reason = e instanceof Error && /^HTTP [0-9]{3}$/.test(e.message) ? e.message
            : e instanceof Error && e.name === 'TimeoutError' ? 'Timed out' : 'Feed unavailable'
          failed.run(source, reason)
          console.warn(source, reason)
        }
      }
    }
    await Promise.all(Array.from({ length: 5 }, worker))
  }
  return {
    refresh(now = Date.now()) {
      return (pending ??= collect(now).finally(() => {
        pending = undefined
      }))
    },
    stop() { stopped = true },
    wait() {
      return pending
    },
    reports(now: number) {
      const rows = db
        .prepare('SELECT * FROM regional_reports WHERE published>=? AND seen<=? ORDER BY published DESC')
        .all(now - 7 * day, now) as unknown as Report[]
      return rows.filter((r) => !editions[r.source] || englishEdition(r.title, r.summary))
    },
  }
}
