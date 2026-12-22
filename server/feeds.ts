import { countryOf } from './places.ts'
import { decodeHTML } from 'entities'
import { XMLParser } from 'fast-xml-parser'
import { type Platform, type Story } from '../src/topics.ts'

export type Post = Story & {
  tags: string
  excerpt?: string
  profileCountry?: string
  devAccount?: string
}
const xml = new XMLParser({
  ignoreAttributes: false,
  parseTagValue: false,
  processEntities: false,
  isArray: (name) => ['entry', 'item', 'category'].includes(name),
})
function clean(value: unknown) {
  if (typeof value !== 'string') return ''
  return decodeHTML(decodeHTML(value))
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, ' ')
    .trim()
}

function link(value: unknown) {
  if (typeof value !== 'string') return ''
  try {
    const url = new URL(value)
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return ''
    url.hash = ''
    for (const key of [...url.searchParams.keys()])
      if (/^(utm_|fbclid|gclid)/i.test(key)) url.searchParams.delete(key)
    return url.href
  } catch {
    return ''
  }
}
export function endpoint(name: Platform, now: number) {
  const since = new Date(now - 2 * 86400000).toISOString().slice(0, 10)
  return {
    'Hacker News': 'https://hn.algolia.com/api/v1/search_by_date?tags=story&hitsPerPage=500',
    DEV: 'https://dev.to/api/articles/latest?per_page=400',
    GitHub:
      'https://api.github.com/search/repositories?q=created:>' +
      since +
      '+fork:false&sort=stars&order=desc&per_page=100',
    Mastodon: 'https://mastodon.social/api/v1/trends/statuses?limit=40',
    Bluesky:
      'https://public.api.bsky.app/xrpc/app.bsky.feed.getFeed?feed=at%3A%2F%2Fdid%3Aplc%3Az72i7hdynmk6r22z27h6tvur%2Fapp.bsky.feed.generator%2Fwhats-hot&limit=100',
    'YouTube Science': 'https://www.youtube.com/feeds/videos.xml?channel_id=UCHnyfMqiRRG1u-2MsSQLbXA',
    MarketWatch: 'https://feeds.marketwatch.com/marketwatch/topstories/',
    Dezeen: 'https://www.dezeen.com/feed/',
    Lobsters: 'https://lobste.rs/rss',
    Variety: 'https://variety.com/feed/',
    'CNA Asia': 'https://www.channelnewsasia.com/api/v1/rss-outbound-feed?_format=xml&category=6511',
    'YouTube News': 'https://www.youtube.com/feeds/videos.xml?channel_id=UC16niRr50-MSBwiO3YDb3RA',
    'BBC World': 'https://feeds.bbci.co.uk/news/world/rss.xml',
    'BBC Business': 'https://feeds.bbci.co.uk/news/business/rss.xml',
    'Guardian Culture': 'https://www.theguardian.com/culture/rss',
    'Guardian World': 'https://www.theguardian.com/world/rss',
    'Al Jazeera': 'https://www.aljazeera.com/xml/rss/all.xml',
    ScienceDaily: 'https://www.sciencedaily.com/rss/top/science.xml',
    'NPR Music': 'https://feeds.npr.org/1039/rss.xml',
    NASA: 'https://www.nasa.gov/feed/',
    arXiv:
      'https://export.arxiv.org/api/query?search_query=cat:cs.RO+OR+cat:astro-ph.EP+OR+cat:physics.ao-ph+OR+cat:cs.CV&sortBy=submittedDate&sortOrder=descending&max_results=80',
  }[name]
}
export const intervals: Record<Platform, number> = {
  'Hacker News': 120,
  DEV: 180,
  GitHub: 900,
  Mastodon: 900,
  Bluesky: 900,
  'YouTube Science': 900,
  MarketWatch: 900,
  Dezeen: 900,
  Lobsters: 900,
  Variety: 900,
  'CNA Asia': 900,
  'YouTube News': 900,
  'BBC World': 900,
  'BBC Business': 900,
  'Guardian Culture': 900,
  'Guardian World': 900,
  'Al Jazeera': 900,
  ScienceDaily: 900,
  'NPR Music': 900,
  NASA: 1800,
  arXiv: 21600,
}

export function parseFeed(source: Platform, body: string, now: number): Post[] {
  const rows: Post[] = []
  function add(
    title: unknown,
    href: unknown,
    date: unknown,
    tags: unknown = '',
    discussion?: string,
    image?: string,
    excerpt?: string,
  ) {
    const published = typeof date === 'string' ? Date.parse(date) : NaN
    const url = link(href) || discussion
    const text = clean(title)
    if (!text || !url || !Number.isFinite(published) || published > now + 60000) return
    rows.push({
      source,
      title: text.slice(0, 350),
      url,
      published,
      tags: clean(Array.isArray(tags) ? tags.join(' ') : tags).slice(0, 600),
      discussion,
      image,
      excerpt,
    })
  }
  if (source === 'Mastodon') {
    for (const p of JSON.parse(body)) {
      if (p.visibility !== 'public' || p.sensitive || p.spoiler_text || p.language !== 'en' || p.reblog)
        continue
      const before = rows.length
      add(
        clean(p.content)
          .replace(/<[^>]*>/g, ' ')
          .replace(/https?:\/\/\S+/g, ''),
        p.url,
        p.created_at,
      )
      if (rows.length > before && Array.isArray(p.account?.fields)) {
        const codes = new Set<string>()
        for (const field of p.account.fields) {
          if (!/^(country|location|based in)$/i.test(clean(field?.name))) continue
          const code = countryOf(clean(field.value).replace(/<[^>]*>/g, ''))
          if (code) codes.add(code)
        }
        if (codes.size === 1) rows[before].profileCountry = [...codes][0]
      }
    }
  } else if (source === 'Bluesky') {
    for (const { post: p } of JSON.parse(body).feed) {
      const id = p?.uri?.match(/^at:\/\/(did:plc:[a-z0-9]+)\/app\.bsky\.feed\.post\/([\w-]+)$/)
      if (
        !id ||
        !p.record?.langs?.includes('en') ||
        p.labels?.length ||
        p.author?.labels?.length ||
        p.record.reply
      )
        continue
      add(
        clean(p.record.text).replace(/https?:\/\/\S+/g, ''),
        'https://bsky.app/profile/' + id[1] + '/post/' + id[2],
        p.record.createdAt,
      )
    }
  } else if (source === 'Hacker News') {
    for (const r of JSON.parse(body).hits) {
      if (!/^\d+$/.test(r?.objectID)) continue
      add(r.title, r.url, r.created_at, '', 'https://news.ycombinator.com/item?id=' + r.objectID)
    }
  } else if (source === 'DEV') {
    for (const r of JSON.parse(body)) {
      const before = rows.length
      add(r?.title, r?.url, r?.published_at, r?.tag_list)
      if (
        rows.length > before &&
        typeof r.user?.username === 'string' &&
        /^[\w-]+$/.test(r.user.username)
      )
        rows[before].devAccount = r.user.username.toLowerCase()
    }
  } else if (source === 'GitHub') {
    for (const r of JSON.parse(body).items) {
      if (!r?.full_name || r.fork) continue
      add(r.full_name + (r.description ? ' — ' + r.description : ''), r.html_url, r.created_at, r.topics)
    }
  } else {
    if (/<!DOCTYPE|<!ENTITY/i.test(body)) throw Error('Unexpected feed format')
    const parsed = xml.parse(body)
    if (source.startsWith('YouTube ')) {
      for (const r of parsed.feed.entry) {
        const id = r['yt:videoId']
        if (/^[\w-]{11}$/.test(id)) add(r.title, 'https://www.youtube.com/watch?v=' + id, r.published)
      }
    } else if (source !== 'arXiv') {
      for (const r of parsed.rss.channel.item) {
        const media = [r['media:content'], r['media:thumbnail']]
          .flat()
          .map((m) => link(clean(m?.['@_url'])))
          .find((url) =>
            /^https:\/\/(?:ichef\.bbci\.co\.uk|i\.guim\.co\.uk|media\.npr\.org|www\.aljazeera\.com)\//i.test(
              url,
            ),
          )
        const description = clean(r.description)
          .replace(/<[^>]*>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
        const excerpt =
          description.match(/^.{35,260}?[.!?](?=\s|$)/u)?.[0] ??
          (description.length >= 35 && description.length <= 260 ? description : undefined)
        add(
          clean(r.title).replace(/<[^>]+>/g, ''),
          clean(r.link),
          r.pubDate,
          r.category,
          undefined,
          media,
          excerpt,
        )
      }
    } else {
      for (const r of parsed.feed.entry) {
        if (!/^https?:\/\/arxiv.org\/abs\/\d{4}\.\d{4,5}/.test(r.id)) continue
        add(
          r.title,
          r.id.replace('http:', 'https:'),
          r.published,
          r.category?.map((c: Record<string, string>) => c['@_term']),
        )
      }
    }
  }
  if (!rows.length) throw Error('No valid items')
  return rows
}

export class FeedError extends Error {
  retryAt: number
  constructor(status: number, headers: Headers, now: number) {
    super(
      status === 429 || headers.get('x-ratelimit-remaining') === '0' ? 'Rate limited' : 'HTTP ' + status,
    )
    const retry = headers.get('retry-after')
    this.retryAt = Math.max(
      Number(headers.get('x-ratelimit-reset')) * 1000 || 0,
      retry ? (Number.isFinite(+retry) ? now + Number(retry) * 1000 : Date.parse(retry) || 0) : 0,
    )
  }
}

export async function fetchFeed(name: Platform, now: number) {
  const response = await fetch(endpoint(name, now), {
    signal: AbortSignal.timeout(22000),
    headers: {
      'User-Agent': 'FESMLocal/0.2',
      Accept: name === 'DEV' ? 'application/vnd.forem.api-v1+json' : '*/*',
    },
  })
  if (!response.ok) throw new FeedError(response.status, response.headers, now)
  if (!response.body) throw Error('Missing feed')
  const decoder = new TextDecoder()
  let text = '',
    bytes = 0
  for await (const chunk of response.body) {
    bytes += chunk.byteLength
    if (bytes > 6_000_000) throw Error('Unexpected response size')
    text += decoder.decode(chunk, { stream: true })
  }
  text += decoder.decode()
  const rows = parseFeed(name, text, Date.now())
  const images = new Map<string, string>()
  if (name === 'DEV') for (const r of JSON.parse(text)) images.set(link(r.url), link(r.cover_image))
  if (name === 'NASA')
    for (const item of text.split('<item>').slice(1)) {
      const url = item.match(/<link>(.*?)<\/link>/)?.[1]
      const photo = item.match(/https:\/\/[\w.-]+\.nasa\.gov\/[^"'<>\s]+?\.(?:jpe?g|png|webp)/i)?.[0]
      if (url && photo) images.set(link(url), photo)
    }
  return rows.map((p) => ({ ...p, image: images.get(p.url) || p.image }))
}
