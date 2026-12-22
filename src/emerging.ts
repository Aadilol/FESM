import { publisher } from './origin.ts'
import { hour, trackConversation, type Moment } from './history.ts'
import type { Conversation, Snapshot } from './topics.ts'

export function detect(group: Conversation, data: Snapshot) {
  const now = data.discovery.asOf || data.asOf
  if (now > data.asOf || data.asOf - now > 10 * 60000) return
  const seen = new Set<string>(),
    titles = new Set<string>()
  const bins = Array.from({ length: 12 }, (_, i) => (i === 11 ? 0 : (group.background?.[i] ?? 0)))
  const accounts = new Map<string, Set<string>[]>()
  const posts = [...group.stories]
    .sort((a, b) => a.published - b.published)
    .filter((p) => {
      const age = now - p.published
      if (age < 0 || age >= 24 * hour) return false
      const url = p.url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')
      const title = p.title.toLowerCase().trim().replace(/\s+/g, ' ')
      if (seen.has(url) || titles.has(title)) return false
      const author = publisher(p).toLowerCase()
      const tokens = new Set(title.match(/[\p{L}\d]+/gu) ?? [])
      const previous = accounts.get(author) ?? []
      if (
        tokens.size >= 4 &&
        previous.some(
          (words) =>
            [...tokens].filter((w) => words.has(w)).length >= 0.8 * Math.max(tokens.size, words.size),
        )
      )
        return false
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
  const publishers = new Set(posts.map((p) => publisher(p).toLowerCase())).size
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
  const strong = coverage >= 3 && recent >= 3 && publishers >= 2 && feeds >= 2
  const rank =
    (recent - (baseline ?? 0)) *
    (1 + Math.log2(publishers)) *
    (1 + 0.4 * (feeds - 1)) *
    (1 - previous / recent) *
    (publishers / recent)
  return {
    group,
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
