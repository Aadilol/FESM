import { boundedText, sourceFetch } from './source.ts'
import {cityCountry} from './events.ts'
import type { DatabaseSync } from 'node:sqlite'
import { countries, accountKey, firstPost } from '../src/geography.ts'
import type { Post } from './feeds.ts'
import type { Conversation } from '../src/topics.ts'
const names = new Map<string, string>()
const available = new Set(countries.map((c) => c.code).filter((code) => /^[A-Z]{2}$/.test(code)))
for (const locale of [
  'en',
  'de',
  'es',
  'fr',
  'it',
  'pt',
  'nl',
  'tr',
  'pl',
  'ja',
  'ko',
  'zh',
  'ar',
  'hi',
  'uk',
  'ru',
]) {
  const regions = new Intl.DisplayNames([locale], { type: 'region', fallback: 'none' })
  for (const code of available) {
    const label = regions.of(code)
    if (label && label.length > 2) names.set(label.toLowerCase(), code)
  }
}
for (const { name, code } of countries) if (available.has(code)) names.set(name.toLowerCase(), code)
const countryNames = new Set(names.keys())
for (const [name, code] of Object.entries({
  'u.s.': 'US',
  'u.s.a': 'US',
  'u.k.': 'GB',
  us: 'US',
  'united states of america': 'US',
  'viet nam': 'VN',
  vietnam: 'VN',
  'south korea': 'KR',
  'korea, republic of': 'KR',
  'czech republic': 'CZ',
  uae: 'AE',
  'the netherlands': 'NL',
  nederland: 'NL',
  españa: 'ES',
  italia: 'IT',
  méxico: 'MX',
  'são paulo, sp': 'BR',
  'rio de janeiro': 'BR',
  'san francisco bay area': 'US',
  'new york, ny': 'US',
  'san francisco, ca': 'US',
  'seattle, wa': 'US',
  'austin, tx': 'US',
  'los angeles, ca': 'US',
  'london, uk': 'GB',
  'london, england': 'GB',
  berlin: 'DE',
  münchen: 'DE',
  amsterdam: 'NL',
  'tel aviv': 'IL',
  dubai: 'AE',
  karachi: 'PK',
  lahore: 'PK',
  islamabad: 'PK',
  dhaka: 'BD',
  chennai: 'IN',
  kolkata: 'IN',
  pune: 'IN',
  ahmedabad: 'IN',
  noida: 'IN',
  gurugram: 'IN',
  'bengaluru, karnataka': 'IN',
  'bangalore, karnataka': 'IN',
  'mumbai, maharashtra': 'IN',
  'hyderabad, telangana': 'IN',
  'new york': 'US',
  'los angeles': 'US',
  'san diego': 'US',
  nairobi: 'KE',
  'cape town': 'ZA',
  johannesburg: 'ZA',
  'lagos, nigeria': 'NG',
  jakarta: 'ID',
  'ho chi minh city': 'VN',
  'kuala lumpur': 'MY',
  bangkok: 'TH',
  seoul: 'KR',
  'hong kong': 'HK',
  usa: 'US',
  'u.s.a.': 'US',
  'united states': 'US',

  uk: 'GB',
  'united kingdom': 'GB',
  england: 'GB',
  scotland: 'GB',
  wales: 'GB',
  brasil: 'BR',
  deutschland: 'DE',
  türkiye: 'TR',
  bengaluru: 'IN',
  bangalore: 'IN',
  mumbai: 'IN',
  'new delhi': 'IN',
  tokyo: 'JP',
  'são paulo': 'BR',
  'new york city': 'US',
  'san francisco': 'US',
}))
  names.set(name, code)
export function countryOf(location: string) {
  if (typeof location !== 'string' || /[|/;]/.test(location)) return ''
  const flags = new Set<string>()
  const clean = location
    .normalize('NFC')
    .replace(/\p{Regional_Indicator}{2}/gu, (flag) => {
      const code = Array.from(flag, (c) => String.fromCharCode(c.codePointAt(0)! - 0x1f1e6 + 65)).join(
        '',
      )
      if (available.has(code)) flags.add(code)
      return ''
    })
    .toLowerCase()
    .trim()
    .replace(/\s*,\s*/g, ', ')
  const parts = clean.split(', ')
  const last = parts.at(-1)!
  if (last === 'georgia' || last === 'congo' || flags.size > 1) return ''
  const match = names.get(clean) ?? names.get(last)
  if (parts.slice(0, -1).some((part) => countryNames.has(part) && names.get(part) !== match)) return ''
  const flag = [...flags][0]
  if (flag && match && flag !== match) return ''
  return match ?? (!clean ? flag : cityCountry(clean)) ?? ''
}

type Lookup = { code: string; basis: string }
const empty = { code: '', basis: '' }
async function request(url: string) {
  const res = await sourceFetch(url, { signal: AbortSignal.timeout(5000) })
  if (res.status === 404) return null
  if (!res.ok) {
    const until =
      Number(res.headers.get('retry-after')) * 1000 ||
      Number(res.headers.get('x-ratelimit-reset')) * 1000 - Date.now()
    throw Object.assign(new Error(String(res.status)), { delay: Math.max(60000, until) })
  }
  return JSON.parse(await boundedText(res, 256000))
}
export async function resolveAccount(key: string, load = request): Promise<Lookup> {
  const direct = key.startsWith('gh:')
  let login = key.slice(3)
  if (!direct) {
    const profile = await load('https://dev.to/api/users/by_username?url=' + encodeURIComponent(key))
    if (!profile || profile.username?.toLowerCase() !== key) return empty
    const code = countryOf(profile.location ?? '')
    if (code) return { code, basis: 'DEV profile' }
    login = profile.github_username
  }
  if (!login || !/^[a-z\d][a-z\d-]{0,38}$/i.test(login)) return empty
  const owner = await load('https://api.github.com/users/' + login)
  if (!owner || owner.login?.toLowerCase() !== login.toLowerCase()) return empty
  const code = countryOf(owner.location ?? '')
  return code
    ? { code, basis: direct ? 'GitHub repository owner' : 'GitHub linked by DEV author' }
    : empty
}
export function places(db: DatabaseSync) {
  db.exec(
    'CREATE TABLE IF NOT EXISTS account_country(account TEXT PRIMARY KEY, code TEXT, basis TEXT, checked INTEGER)',
  )
  db.exec('CREATE TABLE IF NOT EXISTS dev_byline(url TEXT PRIMARY KEY,author TEXT,checked INTEGER)')
  const byline = db.prepare('SELECT author FROM dev_byline WHERE url=? AND checked<=?')
  const addByline = db.prepare('INSERT OR REPLACE INTO dev_byline VALUES(?,?,?)')
  const get = db.prepare('SELECT code,checked FROM account_country WHERE account=?')
  const put = db.prepare('INSERT OR REPLACE INTO account_country VALUES (?,?,?,?)')
  const read = db.prepare(
    "SELECT account,code,basis FROM account_country WHERE checked BETWEEN ? AND ? AND code!=''",
  )
  const day = 86400000
  let retry = 0
  return {
    ingest(posts: Post[], now: number) {
      for (const p of posts) {
        if (p.source === 'Mastodon' && p.profileCountry)
          put.run('post:' + p.url, p.profileCountry, 'Mastodon profile field', now)
        if (p.source === 'DEV' && p.devAccount && p.devAccount !== accountKey(p))
          addByline.run(p.url, p.devAccount, now)
      }
    },
    snapshot(now: number): Record<string, Lookup> {
      const values: Record<string, Lookup> = Object.fromEntries(
        read
          .all(now - 7 * day, now)
          .map((row) => [String(row.account), { code: String(row.code), basis: String(row.basis) }]),
      )
      for (const row of db
        .prepare('SELECT url,author FROM dev_byline WHERE checked BETWEEN ? AND ?')
        .all(now - 7 * day, now)) {
        const value = values[String(row.author)]
        if (value?.code) values['post:' + row.url] = value
        else values['post:' + row.url] = empty
      }
      return values
    },
    async refresh(groups: Conversation[], now: number, max = 12) {
      if (now < retry) return
      db.prepare('DELETE FROM account_country WHERE checked < ?').run(now - 7 * day)
      db.prepare('DELETE FROM dev_byline WHERE checked < ?').run(now - 7 * day)
      const keys = new Set(
        groups.flatMap((g) => {
          const p = firstPost(g, now)
          if (!p) return []
          const owner = p.source === 'DEV' ? byline.get(p.url, now)?.author : undefined
          const a = owner ? String(owner) : accountKey(p)
          return a ? [a] : []
        }),
      )
      let n = 0
      for (const key of keys) {
        const row = get.get(key)
        if (row && now - Number(row.checked) < (row.code ? 7 : 1) * day) continue
        if (n++ >= max) break
        try {
          const { code, basis } = await resolveAccount(key)
          put.run(key, code, basis, Date.now())
        } catch (e) {
          const delay = e instanceof Error && 'delay' in e ? Number(e.delay) : 60000
          retry = Date.now() + delay
          if (max <= 12 || delay > 120000 || !(e instanceof Error && e.message === '429')) break
          console.warn('Rate limit reached. Waiting before continuing.')
          await new Promise((r) => setTimeout(r, delay))
        }
        await new Promise((r) => setTimeout(r, key.startsWith('gh:') ? 1250 : 3200))
      }
    },
  }
}
