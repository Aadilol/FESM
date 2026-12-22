import { topics, type Platform, type Story, type Snapshot } from './topics.ts'

export const sections: Record<Platform, string> = {
  'Hacker News': 'Developers',
  DEV: 'Developers',
  GitHub: 'Developers',
  Lobsters: 'Developers',
  Bluesky: 'Social',
  Mastodon: 'Social',
  NASA: 'Science',
  arXiv: 'Science',
  ScienceDaily: 'Science',
  'YouTube Science': 'Science',
  'BBC World': 'News',
  'Guardian World': 'News',
  'Al Jazeera': 'News',
  'CNA Asia': 'News',
  'YouTube News': 'News',
  'BBC Business': 'Business',
  MarketWatch: 'Business',
  'Guardian Culture': 'Culture',
  'NPR Music': 'Culture',
  Variety: 'Culture',
  Dezeen: 'Culture',
}
export const communities = [...new Set(Object.values(sections))]
const extra: Record<string, RegExp> = {
  'Conflict & diplomacy':
    /\b(wars?|military|troops|airstrikes?|missiles?|ceasefire|peace talks|invasion|diplomacy|sanctions|army|forces|armed|bombing|hezbollah)\b/i,
  'Public affairs':
    /\b(senate|elections?|protests?|president|politic\w*|court|law|parliament|minister|government|vote\w*|police|officials|democracy|congress|campaign)\b/i,
  Health:
    /\b(health|hospitals?|patients?|vaccines?|cancer|disease\w*|illness|doctors?|medical|treatment|virus)\b/i,
  Sport: /\b(sports?|football|cricket|soccer|basketball|world cup|championship|league)\b/i,
}
const labels = [...topics, ...Object.keys(extra).map((name) => ({ name }))]
export type Coverage = {
  name: string
  counts: number[]
  examples: Story[][]
  sources: Partial<Record<Platform, number>>
}
export function summarize(rows: { id: number; post: Story }[], asOf: number) {
  return communities.map((name) => {
    const counts = labels.map(() => 0),
      examples: Story[][] = labels.map(() => []),
      sources: Coverage['sources'] = {}
    const urls = new Set<string>(),
      titles = new Set<string>()
    for (const { id: base, post } of rows) {
      const match =
        base === topics.length - 1 ? Object.values(extra).findIndex((re) => re.test(post.title)) : -1
      const id = match < 0 ? base : topics.length + match
      if (sections[post.source] !== name || post.published > asOf || asOf - post.published >= 86400000)
        continue
      const title = post.title.toLowerCase().replace(/\s+/g, ' ').trim()
      if (urls.has(post.url) || titles.has(title)) continue
      urls.add(post.url)
      titles.add(title)
      counts[id]++
      sources[post.source] = (sources[post.source] ?? 0) + 1
      if (examples[id].length < 3)
        examples[id].push({
          title: post.title,
          url: post.url,
          source: post.source,
          published: post.published,
        })
    }
    return { name, counts, examples, sources }
  })
}
export function compare(data: Snapshot, left: string, right: string) {
  const coverage =
    data.coverage ??
    summarize(
      data.clusters.flatMap((c) => c.stories.map((post) => ({ id: c.id, post }))),
      data.asOf,
    )
  const sides = [left, right].map((name) => {
    const item = coverage.find((c) => c.name === name)!
    return { ...item, total: item.counts.reduce((a, b) => a + b, 0) }
  })
  const rows = labels
    .map((topic, id) => {
      const shares = sides.map((c) => (c.total ? c.counts[id] / c.total : 0))
      return { id, topic, shares, gap: shares[0] - shares[1] }
    })
    .filter((r) => r.shares.some(Boolean))
    .sort(
      (a, b) =>
        Number(a.id === topics.length - 1) - Number(b.id === topics.length - 1) ||
        Math.abs(b.gap) - Math.abs(a.gap),
    )
  const links = data.discovery.groups.flatMap((group) => {
    const stories = group.stories
      .filter((p) => p.published <= data.asOf && data.asOf - p.published < 86400000)
      .sort((a, b) => a.published - b.published)
    const a = stories.find((p) => sections[p.source] === left),
      b = stories.find((p) => sections[p.source] === right)
    return a && b ? [{ group, a, b }] : []
  })
  return { sides, rows, links }
}
