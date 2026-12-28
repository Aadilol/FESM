import { aroundTheWeb, topics, type Platform, type Story, type Snapshot } from './topics.ts'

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
const labels = topics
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
      const id = base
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
  const sample = comparisonSample(Math.min(...sides.map(side => side.total)))
  const rows = labels
    .map((topic, id) => {
      const counts = sides.map(side => side.counts[id] ?? 0)
      const shares = sides.map((side, i) => side.total ? counts[i] / side.total : 0)
      return { id, topic, counts, shares, gap: shares[0] - shares[1] }
    })
    .filter((r) => r.shares.some(Boolean))
    .sort(
      (a, b) =>
        Number(a.id === aroundTheWeb) - Number(b.id === aroundTheWeb) ||
        (sample === 'counts'
          ? b.counts[0] + b.counts[1] - a.counts[0] - a.counts[1]
          : Math.abs(b.gap) - Math.abs(a.gap)),
    )
  const links = data.discovery.groups.flatMap((group) => {
    const stories = group.stories
      .filter((p) => p.published <= data.asOf && data.asOf - p.published < 86400000)
      .sort((a, b) => a.published - b.published)
    const a = stories.find((p) => sections[p.source] === left),
      b = stories.find((p) => sections[p.source] === right)
    return a && b ? [{ group, a, b }] : []
  })
  const highlight = sample === 'full' ? rows.find(row => row.id !== aroundTheWeb && Math.abs(row.gap) >= .05) : undefined
  return { sides, rows, links, sample, highlight }
}

export function comparisonSample(total: number) {
  if (total < 10) return 'counts'
  if (total < 30) return 'limited'
  return 'full'
}
