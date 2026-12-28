import { cleanHeadline, headlineQuality, headlineTerms, sameHeadline } from './headline.ts'
import { reportKey, newsByCountry, publisherName, type NewsReport, type EventStory } from './news.ts'
import { publisher } from './origin.ts'
import { hour, trackConversation, type Moment } from './history.ts'
import type { Conversation, Snapshot } from './topics.ts'

export function conversationPublisher(post: Conversation['stories'][number]) {
  const url = new URL(post.url)
  if (post.source === 'Bluesky' && url.pathname.startsWith('/profile/')) {
    return url.hostname + '/' + url.pathname.split('/')[2]
  }
  if (post.source === 'Mastodon' && url.pathname.startsWith('/@')) {
    return url.hostname + '/' + url.pathname.split('/')[1]
  }
  return publisher(post)
}

export function detect(group: Conversation, data: Snapshot) {
  const now = data.discovery.asOf || data.asOf
  if (now > data.asOf || data.asOf - now > 10 * 60000) return
  const seen = new Set<string>(),
    titles = new Set<string>()
  const bins = Array.from({ length: 12 }, (_, i) => (i === 11 ? 0 : (group.background?.[i] ?? 0)))
  const accounts = new Map<string, Set<string>[]>()
  const recentAuthors = new Map<string, number>()
  const posts = [...group.stories]
    .sort((a, b) => a.published - b.published)
    .filter((p) => {
      const age = now - p.published
      if (age < 0 || age >= 24 * hour) return false
      if (!headlineQuality(p)) return false
      const url = reportKey(p.url).replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')
      const title = p.title.toLowerCase().trim().replace(/\s+/g, ' ')
      if (seen.has(url) || titles.has(title)) return false
      const author = conversationPublisher(p).toLowerCase()
      const tokens = headlineTerms(cleanHeadline(p))
      const previous = accounts.get(author) ?? []
      if (previous.some(words => sameHeadline(words, tokens))) return false
      if (age < 2 * hour) {
        const count = recentAuthors.get(author) ?? 0
        if (count >= 2) return false
        recentAuthors.set(author, count + 1)
      }
      previous.push(tokens)
      accounts.set(author, previous)
      seen.add(url)
      titles.add(title)
      bins[11 - Math.floor(age / (2 * hour))]++
      return age < 2 * hour
    })
  posts.reverse()
  const recent = posts.length,
    previous = bins[10]
  const publishers = new Set(posts.map((p) => conversationPublisher(p).toLowerCase())).size
  if (recent < 2 || publishers < 2 || recent <= previous) return
  const feeds = new Set(posts.map((p) => p.source)).size
  const volume = bins.map((_, i) =>
    data.clusters.reduce((sum, c) => sum + c.history[2 * i] + c.history[2 * i + 1], 0),
  )
  const priorVolume = volume.slice(0, 11).reduce((n, x) => n + x, 0)
  const coverage = volume.slice(0, 11).filter(Boolean).length
  const prior = bins.slice(0, 11).reduce((n, x) => n + x, 0)
  // Use the higher of observed average and volume-adjusted expectation.
  // Do not infer a quiet day from gaps or an empty cache.
  const baseline = coverage ? Math.max(prior / coverage, (prior * volume[11]) / priorVolume) : null
  if (baseline !== null && recent < 2 * baseline) return
  const strong = coverage >= 3 && recent - previous >= 2 && publishers >= 3 && feeds >= 2
  const rank =
    (recent - (baseline ?? 0)) *
    (1 + Math.log2(publishers)) *
    (1 + 0.4 * (feeds - 1)) *
    (1 - previous / recent) *
    (publishers / recent)
  return {
    group,
    title: representativeTitle(group, posts),
    posts,
    bins,
    volume,
    previous,
    recent,
    publishers,
    feeds,
    coverage,
    baseline,
    strong,
    rank,
  }
}
export function representativeTitle(group: Conversation, posts: Conversation['stories']) {
  const candidates = posts.map(post => {
    const title = cleanHeadline(post).replace(/^(ask|show) hn:\s*/i, '')
    return { title, terms: headlineTerms(title), quality: headlineQuality(post, title) }
  })
  const ranked = candidates.map(item => {
    const peers = candidates.filter(other => other !== item).map(other =>
      [...item.terms].filter(word => other.terms.has(word)).length / Math.max(1, Math.min(item.terms.size, other.terms.size)))
    return { title: item.title, score: item.quality * 2 + peers.reduce((sum, overlap) => sum + overlap, 0) }
  }).sort((a, b) => b.score - a.score)
  return ranked[0]?.title || group.name
}

export type Signal = NonNullable<ReturnType<typeof detect>>
export function emerging(data: Snapshot) {
  return data.discovery.groups
    .map((g) => detect(g, data))
    .filter((s): s is Signal => !!s)
    .sort(
      (a, b) =>
        Number(b.strong) - Number(a.strong) || b.rank - a.rank || a.group.key.localeCompare(b.group.key),
    )
}

export function firstSignal(signal: Signal, frames: Moment[], at: number, crossFeed = false) {
  const past = frames.filter((f) => f.asOf <= at)
  const groups = trackConversation(past, signal.group)
  for (const [i, f] of past.entries()) {
    const g = groups[i]
    if (!g) continue
    const state = detect(g, f)
    if (state && (!signal.strong || state.strong) && (!crossFeed || state.feeds > 1))
      return { frame: f, group: g }
  }
}

const newsWindow = 3 * hour

export function emergingNews(reports: NewsReport[], asOf: number) {
  if (!asOf) return []
  const events = [...newsByCountry(reports, asOf, 48, 'All news').values()].flat()
  const bundles = new Map<string, { story: EventStory; reports: Map<string, NewsReport> }>()
  for (const story of events) {
    const coverage = story.shared?.reports ?? story.reports
    const key = coverage.find(report => report.eventId)?.eventId ??
      (story.shared ? reportKey(coverage[0].url) : reportKey(story.lead.url))
    const bundle = bundles.get(key) ?? { story, reports: new Map<string, NewsReport>() }
    if (story.score > bundle.story.score) bundle.story = story
    for (const report of coverage) bundle.reports.set(reportKey(report.url), report)
    bundles.set(key, bundle)
  }

  return [...bundles].flatMap(([key, bundle]) => {
    const outlets = new Set<string>()
    const headlines = new Set<string>()
    const firstReports = [...bundle.reports.values()].sort((a, b) => a.published - b.published)
      .filter(report => {
        const name = publisherName(report.source)
        if (outlets.has(name)) return false
        outlets.add(name)
        // Reprints from different outlets should not create a burst of independent coverage.
        const title = report.title.toLowerCase().replace(/[^\p{L}\d]/gu, '')
        if (headlines.has(title)) return false
        headlines.add(title)
        return true
      })
    const recent = firstReports.filter(report => asOf - report.published < newsWindow)
    const previous = firstReports.filter(report => {
      const age = asOf - report.published
      return age >= newsWindow && age < 2 * newsWindow
    }).length
    if (recent.length < 2 || recent.length <= previous || recent.length < previous * 1.5) return []
    const strong = recent.length >= 3 && recent.length - previous >= 2
    const report = recent.find(item => item.code === bundle.story.lead.code) ?? recent[0]
    const bins = Array.from({length: 8}, () => 0)
    for (const item of firstReports) {
      const bin = 7 - Math.floor((asOf - item.published) / newsWindow)
      if (bin >= 0 && bin < bins.length) bins[bin]++
    }
    return [{
      key, report, story: bundle.story, posts: [...recent].reverse(),
      title: report.title, recent: recent.length, previous, strong, bins,
      rank: (recent.length - previous) * (1 + bundle.story.score / 100),
    }]
  }).sort((a, b) => Number(b.strong) - Number(a.strong) || b.rank - a.rank || a.key.localeCompare(b.key))
}

export type NewsSignal = ReturnType<typeof emergingNews>[number]
