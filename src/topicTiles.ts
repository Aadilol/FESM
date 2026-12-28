import { topics, type Cluster } from './topics.ts'
import { countries } from './geography.ts'
import { reportKey, type NewsReport } from './news.ts'

export type Tile = {
  name: string
  id: number
  count: number
  recent: number
  prior?: number
  story?: { title: string; source: string; url: string; image?: string }
}

const hour = 3600000
const byCount = (a: Tile, b: Tile) => b.count - a.count || a.name.localeCompare(b.name)
const countryIds = new Map(countries.map((c, id) => [c.code, id]))

export function topicTiles(clusters: Cluster[], at: number, hours: number): Tile[] {
  const span = Math.min(hours, 24)
  const sum = (values: number[]) => values.reduce((a, b) => a + b, 0)
  return clusters.map(t => {
    const recent = sum(t.history.slice(-span))
    return {
      id: t.id, name: topics[t.id].name, count: hours === 168 ? t.count : recent, recent,
      prior: span === 24 ? t.previousDay : sum(t.history.slice(-2 * span, -span)),
      story: t.stories.find(s => s.published <= at && s.published > at - hours * hour),
    }
  }).filter(t => t.count).sort(byCount)
}

export function newsTiles(reports: NewsReport[], at: number, hours: number, byCountry: boolean) {
  const span = Math.min(hours, 24) * hour
  const groups = new Map<string, Tile>()
  const used = new Set<string>()
  const latest = new Map<string, number>()
  for (const r of reports) {
    const age = at - r.published
    const id = countryIds.get(r.code)
    if (!id || r.seen > at || age < 0 || age >= Math.max(hours * hour, span * 2)) continue
    const name = byCountry ? countries[id].name : r.category
    const key = name + ':' + reportKey(r.url)
    if (used.has(key)) continue
    used.add(key)
    const t: Tile = groups.get(name) ?? {
      id: byCountry ? id : -1, name, count: 0, recent: 0, prior: 0,
    }
    if (age < hours * hour) {
      t.count++
      if (r.published > (latest.get(name) ?? -Infinity)) {
        t.story = r
        latest.set(name, r.published)
      }
    }
    if (age < span) t.recent++
    else if (age < 2 * span) t.prior = (t.prior ?? 0) + 1
    groups.set(name, t)
  }
  return [...groups.values()].filter(t => t.count > 0).sort(byCount)
}

export function growthTone({recent, prior}: Tile) {
  if (prior === undefined) return 3
  const change = recent - prior
  if (change >= 3 && recent >= 1.5 * prior) return 1
  if (change >= 2) return 2
  if (change <= -2 && recent <= .75 * prior) return 4
  return 3
}
