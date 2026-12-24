import { countries } from './geography.ts'
export type NewsReport = {
  eventId?: string
  eventStart?: number
  observed?: number
  image?: string
  cityPoint?: [number, number]
  confidence?: 'High' | 'Medium' | 'Limited'
  reason?: string
  affected?: { code: string; evidence: string }[]
  local?: boolean
  publisherCountry?: string
  code: string
  title: string
  url: string
  source: string
  published: number
  seen: number
  category: string
  place: string
  basis: string
  context: string
}
type EventGroup = {
  lead: NewsReport
  reports: NewsReport[]
}
export type EventStory = EventGroup &
  ReturnType<typeof rankEvent> & {
    publishers: number
    significant: boolean
    shared?: { reports: NewsReport[]; codes: string[]; publishers: number; reasons: string[] }
  }
export const sections = [
  'All news',
  'Politics',
  'Sport',
  'Science',
  'Health',
  'Climate',
  'World',
  'Economy',
]
const hour = 3600000
function tokens(title: string) {
  return new Set(
    (
      title
        .toLowerCase()
        .replace(/coal mine/g, 'coalmine')
        .replace(/\b(?:quakes?|tremors?|earthquakes?)\b/g, 'earthquake')
        .replace(/\b(?:polls|elections?)\b/g, 'election')
        .replace(/\b(?:floods?|flooding)\b/g, 'flood')
        .replace(/\b(?:blasts?|explosions?)\b/g, 'explosion')
        .replace(
          /\b(?:hits?|strikes?|rocks?|reports?|reported|updates?|breaking|live|near|dead|killed|death toll)\b/g,
          ' ',
        )
        .match(/[\p{L}\d]{3,}/gu) ?? []
    )
      .map((t) => (t === 'mers' ? t : t.replace(/s$/, '')))
      .filter(
        (t) =>
          ![
            'and',
            'the',
            'for',
            'from',
            'with',
            'after',
            'into',
            'his',
            'her',
            'how',
            'are',
            'new',
            'first',
            'more',
            'over',
            'say',
            'amid',
            'out',
            'than',
            'that',
            'will',
            'who',
            'year',
            'why',
          ].includes(t),
      ),
  )
}
export function publisherName(s: string) {
  return s.startsWith('BBC ') ? 'BBC' : s === 'RNZ Pacific' ? 'RNZ' : s
}
export function reportKey(url: string) {
  try {
    const link = new URL(url)
    link.hash = ''
    for (const key of [...link.searchParams.keys()])
      if (/^(utm_|fbclid$|gclid$)/i.test(key)) link.searchParams.delete(key)
    return link.href
  } catch {
    return url
  }
}

const incidents = new Set([
  'earthquake',
  'flood',
  'explosion',
  'election',
  'mers',
  'nipah',
  'mpox',
  'cholera',
  'coalmine',
])
function affinity(first: NewsReport, r: NewsReport, a: Set<string>, b: Set<string>) {
  const elapsed = r.published - first.published
  if (elapsed >= 48 * hour) return 0
  const city = first.basis.startsWith('GeoNames') && r.basis.startsWith('GeoNames')
  if (city && first.place !== r.place) return 0
  if (first.title.toLowerCase() === r.title.toLowerCase()) return 2
  const shared = [...a].filter((t) => b.has(t))
  const incident = shared.some((t) => incidents.has(t))
  if (!incident && [...a].some((t) => incidents.has(t)) && [...b].some((t) => incidents.has(t))) return 0
  const overlap = shared.length / Math.max(1, Math.min(a.size, b.size))
  const country = countries.find((c) => c.code === r.code)?.name.toLowerCase()
  const specific = shared.some(
    (t) =>
      !incidents.has(t) &&
      t !== country &&
      t !== first.place.toLowerCase() &&
      t !== r.place.toLowerCase() &&
      !['outbreak', 'virus', 'case', 'southern', 'northern', 'eastern', 'western'].includes(t),
  )
  const disease = shared.some((t) => ['mers', 'mpox', 'cholera', 'nipah'].includes(t))
  if (disease && elapsed <= 12 * hour && shared.length >= 3 && first.category === r.category) return 0.65
  if (incident && !specific && !city) return 0
  if (shared.length >= 3 && overlap >= 0.43) return overlap + shared.length / 100
  if (first.category !== r.category || elapsed > 12 * hour || !incident) return 0
  return 0.4 + overlap / 10
}
export const weights = {
  Coverage: 25,
  Momentum: 20,
  Impact: 20,
  Reach: 15,
  Local: 10,
  Recency: 10,
}
function impact(r: NewsReport) {
  if (r.source === 'WHO') return 20
  const title = r.title
  if (/\b(preview|predictions?|odds|anniversary|throwback|opinion|explainer)\b/i.test(title)) return 0
  if (/\b(sentenc(?:e|es|ed|ing)|convict(?:ed|ion)|verdict|trial|acquitted)\b/i.test(title)) return 8
  if (
    /\b(coup|ceasefire|earthquake|outbreak|pandemic|state of emergency|disaster|death toll|evacuat\w*|killed|kills? \d+|referendum|world record|breakthrough|missile attacks?|landslide|tsunami|famine)\b/i.test(
      title,
    )
  )
    return 20
  if (
    /\b(elections?|protests?|summit|resigns?|flood\w*|world cup|championship|grand slam|discov\w*|world.s first|vaccine|missile\w*|sanctions?|rescues?|strikes?|explosion|peace talks|infections?|rate cut|inflation)\b/i.test(
      title,
    )
  )
    return 12
  return 0
}

// Count the first appearance of each publisher. Reposts cannot renew an old event.
export function rankEvent(reports: NewsReport[], at: number, hours: number) {
  const first = new Map<string, NewsReport>()
  for (const r of reports) {
    const key = publisherName(r.source)
    if (!first.has(key) || first.get(key)!.published > r.published) first.set(key, r)
  }
  const sources = [...first.values()]
  const markets = new Set(sources.map((r) => r.publisherCountry).filter(Boolean))
  const headlines = new Set(sources.map((r) => r.title.toLowerCase().replace(/[^\p{L}\d]/gu, '')))
  const breadth = headlines.size
  const span = Math.min(3, hours / 2) * hour
  const recent = sources.filter((r) => at - r.published < span).length
  const prior = sources.filter((r) => at - r.published >= span && at - r.published < 2 * span).length
  const age = (at - Math.max(...sources.map((r) => r.published))) / hour
  const factors = {
    Coverage: Math.min(weights.Coverage, 10 + 5 * (breadth - 1)),
    Momentum: Math.min(weights.Momentum, Math.max(0, Math.min(breadth - 1, recent - prior)) * 10),
    Impact: Math.max(...sources.map(impact)),
    Reach: Math.min(weights.Reach, Math.max(0, markets.size - 1) * 5),
    Local: reports.some((r) => r.local) ? weights.Local : 0,
    Recency: Math.round(weights.Recency * 2 ** (-age / 12)),
  }
  const raw = Object.values(factors).reduce((sum, n) => sum + n, 0)
  // Avoid week-old clusters occupying the live slots indefinitely.
  const score = Math.round(raw * 2 ** (-Math.max(0, age - 24) / 48))
  return {
    score,
    factors,
    decay: raw - score,
    recent,
    prior,
    spanHours: span / hour,
    markets: markets.size,
  }
}
export function newsByCountry(
  reports: NewsReport[],
  at: number,
  hours: number,
  section: string,
  localOnly = false,
  highOnly = false,
  crossOnly = false,
) {
  const groups = new Map<number, { story: EventGroup; terms: Set<string> }[]>()
  // Anchor to the earliest report so rolling updates cannot chain unrelated events together.
  const urls = new Set<string>()
  for (const r of [...reports].sort((a, b) => a.published - b.published || a.url.localeCompare(b.url))) {
    if (
      (highOnly && r.confidence !== 'High') ||
      (localOnly && !r.local) ||
      r.seen > at ||
      r.published > at ||
      r.published < at - hours * hour ||
      (section !== 'All news' && r.category !== section)
    )
      continue
    const id = countries.findIndex((c) => c.code === r.code)
    if (id < 1) continue
    const key = id + ':' + reportKey(r.url)
    if (urls.has(key)) continue
    urls.add(key)
    const terms = tokens(r.title)
    const list = groups.get(id) ?? []
    let match: (typeof list)[number] | undefined
    let best = 0
    for (const candidate of list) {
      const score = affinity(candidate.story.reports[0], r, candidate.terms, terms)
      if (score > best) {
        best = score
        match = candidate
      }
    }
    if (match) {
      match.story.reports.push(r)
      if (
        r.source === 'WHO' ||
        (match.story.lead.source !== 'WHO' && r.published > match.story.lead.published)
      )
        match.story.lead = r
    } else list.push({ terms, story: { lead: r, reports: [r] } })
    groups.set(id, list)
  }
  const result = new Map<number, EventStory[]>()
  for (const [id, list] of groups) {
    const sorted = list
      .map(({ story }) => {
        const publishers = new Set(story.reports.map((r) => publisherName(r.source))).size
        return {
          ...story,
          ...rankEvent(story.reports, at, hours),
          publishers,
          significant: publishers >= 2 || story.lead.source === 'WHO',
        }
      })
      .sort(
        (a, b) =>
          b.score - a.score ||
          b.lead.published - a.lead.published ||
          a.lead.url.localeCompare(b.lead.url),
      )
    result.set(id, sorted)
  }
  linkBorders([...result.values()].flat())
  if (crossOnly)
    for (const [id, stories] of result) {
      const linked = stories.filter((s) => s.shared)
      if (linked.length) result.set(id, linked)
      else result.delete(id)
    }
  return new Map([...result].sort((a, b) => b[1][0].score - a[1][0].score))
}

const generic = new Set(
  'cause warning bring damage make landfall alert storm hurricane typhoon cyclone flood earthquake explosion fire wildfire election outbreak protest virus disease case emergency warning people thousand million damage heavy rain wind border death toll kill injured leave displaced force evacuation president minister government police official world cup final win match game league team attack strike drone missile war peace talk deal price rise fall amid country city north south east west northern southern eastern western central today week month day latest 2026'.split(
    ' ',
  ),
)
const countryWords = new Set(countries.flatMap((c) => [...tokens(c.name)]))
function signature(r: NewsReport) {
  const terms = tokens(r.title)
  const storm = r.title.match(/\b(?:Storm|Hurricane|Cyclone|Typhoon) ([A-Z][\p{L}-]{2,})\b/u)?.[1]
  const keys = [...terms].filter((t) => !generic.has(t) && !countryWords.has(t))
  const names = new Set(
    [...r.title.matchAll(/\b[A-Z][\p{L}\d-]{2,}/gu)].flatMap((m) => [...tokens(m[0])]),
  )
  return {
    r,
    terms,
    keys,
    names,
    storm: storm && keys.includes(storm.toLowerCase()) ? storm : undefined,
    url: reportKey(r.url),
  }
}
type Signature = ReturnType<typeof signature>
function connection(a: Signature, b: Signature) {
  if (a.url === b.url || Math.abs(a.r.published - b.r.published) > 48 * hour) return
  const spill =
    a.r.affected?.some((h) => h.code === b.r.code) || b.r.affected?.some((h) => h.code === a.r.code)
  if (
    [...a.terms].some((t) => incidents.has(t)) &&
    [...b.terms].some((t) => incidents.has(t)) &&
    ![...a.terms].some((t) => incidents.has(t) && b.terms.has(t))
  )
    return
  if (a.storm && b.storm && a.storm !== b.storm) return
  if (a.storm && a.storm === b.storm) return 'Named storm · ' + a.storm
  const shared = [...a.terms].filter((t) => b.terms.has(t))
  const incident = shared.find((t) => incidents.has(t))
  if (spill && (incident || shared.length >= 3))
    return 'Reported effects across borders · ' + (incident ?? shared.slice(0, 3).join(', '))

  const clues = a.keys.filter((t) => b.terms.has(t))
  const named = clues.find((t) => a.names.has(t) && b.names.has(t))
  const disruption = shared.find((t) =>
    ['cyberattack', 'outage', 'blackout', 'shutdown', 'recall', 'breach', 'derailment'].includes(t),
  )
  if (
    disruption &&
    clues.length >= 3 &&
    clues.some((t) => t !== disruption && a.names.has(t) && b.names.has(t))
  )
    return 'Shared disruption · ' + clues.join(', ')
  if (a.r.category !== b.r.category) return
  if (!named || clues.length < 2 || shared.length < 3) return
  if (shared.length / Math.max(a.terms.size, b.terms.size) < 0.45) return
  if (!incident && clues.length < 3) return
  return 'Shared headline details · ' + clues.slice(0, 4).join(', ')
}

// Index each headline once. Every new member must match every country already in
// the cluster. A single bridge report cannot chain unrelated events together.
function linkBorders(stories: EventStory[]) {
  type Member = { story: EventStory; signatures: Signature[] }
  type Cluster = { members: Member[]; reasons: Set<string> }
  const index = new Map<string, Set<Cluster>>()
  const clusters: Cluster[] = []
  for (const story of stories.sort(
    (a, b) => a.reports[0].published - b.reports[0].published || a.lead.url.localeCompare(b.lead.url),
  )) {
    const signatures = story.reports.map(signature)
    const keys = new Set(
      signatures.flatMap((s) => [...s.keys, ...[...s.terms].filter((t) => incidents.has(t))]),
    )
    const candidates = new Set<Cluster>()
    for (const key of keys) index.get(key)?.forEach((c) => candidates.add(c))
    let match: Cluster | undefined
    for (const c of candidates) {
      if (c.members.some((m) => m.story.lead.code === story.lead.code)) continue
      const reasons = c.members.map((m) => {
        for (const a of m.signatures)
          for (const b of signatures) {
            const reason = connection(a, b)
            if (reason) return reason
          }
      })
      if (reasons.every(Boolean)) {
        reasons.forEach((r) => c.reasons.add(r!))
        match = c
        break
      }
    }
    if (!match) {
      match = { members: [], reasons: new Set() }
      clusters.push(match)
    }
    match.members.push({ story, signatures })
    for (const key of keys) {
      if (!index.has(key)) index.set(key, new Set())
      index.get(key)!.add(match)
    }
  }
  for (const c of clusters) {
    if (c.members.length < 2) continue
    const seen = new Set<string>()
    const reports = c.members
      .flatMap((m) => m.signatures)
      .sort((a, b) => a.r.published - b.r.published)
      .filter((s) => !seen.has(s.url) && seen.add(s.url))
      .map((s) => s.r)
    const shared = {
      reports,
      codes: c.members.map((m) => m.story.lead.code),
      publishers: new Set(reports.map((r) => publisherName(r.source))).size,
      reasons: [...c.reasons],
    }
    for (const m of c.members) m.story.shared = shared
  }
}

// Preserve the strongest visible lead. Only trade a slot for variety within ten points.
export function balancedRail(visible: number[], stories: Map<number, EventStory[]>, capacity: number) {
  const remaining = visible.filter((id) => stories.get(id)?.length)
  const chosen: number[] = []
  const publishers = new Map<string, number>(),
    categories = new Map<string, number>()
  while (remaining.length && chosen.length < capacity) {
    const best = Math.max(...remaining.map((id) => stories.get(id)![0].score))
    let high = -Infinity,
      index = 0
    remaining.forEach((id, i) => {
      const { lead, score } = stories.get(id)![0]
      if (score < best - 10) return
      const photo = stories.get(id)![0].reports?.some((r) => r.image)
      const adjusted =
        score +
        (chosen.length && photo ? 3 : 0) -
        7 * (publishers.get(publisherName(lead.source)) ?? 0) -
        5 * (categories.get(lead.category) ?? 0)
      if (adjusted > high) {
        high = adjusted
        index = i
      }
    })
    const [id] = remaining.splice(index, 1)
    const { lead } = stories.get(id)![0]
    const source = publisherName(lead.source)
    publishers.set(source, (publishers.get(source) ?? 0) + 1)
    categories.set(lead.category, (categories.get(lead.category) ?? 0) + 1)
    chosen.push(id)
  }
  return chosen
}

// Group by the underlying reports, including every country in a linked event.
export function headlineIndex(news: Map<number, EventStory[]>, latest: boolean) {
  return [...news]
    .flatMap(([id, events]) =>
      events.map((event) => {
        const report = latest
          ? event.reports.reduce((a, b) => (b.published > a.published ? b : a))
          : event.lead
        const keys = (event.shared?.reports ?? event.reports).flatMap((r) => [
          reportKey(r.url),
          'title:' + r.title.toLowerCase().replace(/[^\p{L}\d]/gu, ''),
        ])
        return { id, event, report, keys }
      }),
    )
    .sort(
      (a, b) =>
        (latest ? 0 : b.event.score - a.event.score) ||
        b.report.published - a.report.published ||
        a.report.url.localeCompare(b.report.url),
    )
}

export function splitHeadlines(
  index: ReturnType<typeof headlineIndex>,
  candidates: EventStory[],
  capacity: number,
) {
  const keys = new Map(index.map((row) => [row.event, row.keys]))
  const seen = new Set<string>()
  function reserve(event: EventStory) {
    const ids = keys.get(event)
    if (!ids || ids.some((key) => seen.has(key))) return false
    for (const key of ids) seen.add(key)
    return true
  }
  const cards: EventStory[] = []
  for (const event of candidates) {
    if (cards.length >= capacity) break
    if (reserve(event)) cards.push(event)
  }
  // Camera movement changes only the card selection and overlap markers.
  const cardKeys = new Set(seen)
  seen.clear()
  const headlines = index.filter(row => reserve(row.event))
  const inView = new Set(headlines.filter(row => row.keys.some(key => cardKeys.has(key))).map(row => row.event))
  return { cards, headlines, inView }
}
