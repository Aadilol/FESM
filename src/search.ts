import { countries } from './geography.ts'
import { publisherName, sections, type NewsReport } from './news.ts'
import { areas, type Area } from './regions.ts'
import { topics, type Conversation, type Snapshot, type Story } from './topics.ts'

export const categoryLabel = (name: string) => name === 'World' ? 'Conflict & safety' : name

const countryAliases: Record<string, string> = {
  US: 'USA America', GB: 'UK Britain', KR: 'South Korea', RU: 'Russia', LA: 'Laos',
}
export const countryLabel = (code: string, name: string) =>
  ({ KR: 'South Korea', RU: 'Russia', LA: 'Laos' })[code as 'KR' | 'RU' | 'LA'] ?? name

type Destination =
  | { kind: 'country'; id: number }
  | { kind: 'region'; area: Area }
  | { kind: 'city' | 'story'; report: NewsReport }
  | { kind: 'category'; category: string }
  | { kind: 'topic'; id: number }
  | { kind: 'conversation'; group: Conversation }
  | { kind: 'publisher'; name: string }
  | { kind: 'post'; url: string }

export type SearchResult = {
  title: string
  detail: string
  aliases?: string
  group: string
  destination: Destination
}

export function searchIndex(data: Snapshot, reports: NewsReport[], posts: Story[]) {
  const results: SearchResult[] = []
  const add = (group: string, title: string, detail: string, destination: Destination, aliases?: string) =>
    results.push({ group, title, detail, destination, aliases })

  countries.forEach((country, id) => {
    if (id) add('Places', countryLabel(country.code, country.name), 'Country', { kind:'country', id },
      [country.name, country.code, countryAliases[country.code]].filter(Boolean).join(' '))
  })
  for (const area of areas) add('Places', area.name, area.parent || 'Region', {kind:'region', area})
  for (const category of sections.slice(1)) add('Topics and categories', categoryLabel(category), 'News category', {kind:'category', category}, category)
  data.clusters.forEach(({id, count}) => {
    if (count) add('Topics and categories', topics[id].name, 'Semantic topic', {kind:'topic', id})
  })
  for (const group of data.discovery.groups)
    add('Conversations', group.name, group.stories.length + ' posts', {kind:'conversation', group})

  const cities = new Set<string>()
  const events = new Set<string>()
  const publishers = new Set<string>()
  for (const report of reports) {
    if (report.published > data.asOf || report.seen > data.asOf) continue
    const city = report.code + ':' + report.place
    if (report.cityPoint && !cities.has(city)) {
      cities.add(city)
      add('Places', report.place, 'City · ' + (countries.find(c => c.code === report.code)?.name ?? report.code), {kind:'city', report})
    }
    const publisher = publisherName(report.source)
    publishers.add(publisher)
    const event = report.eventId ?? report.url
    if (events.has(event)) continue
    events.add(event)
    add('News stories', report.title, publisher, {kind:'story', report}, report.place + ' ' + categoryLabel(report.category))
  }
  const urls = new Set<string>()
  for (const post of posts) {
    if (urls.has(post.url) || post.published > data.asOf) continue
    urls.add(post.url)
    add('Posts', post.title, post.source, {kind:'post', url:post.url})
  }
  for (const name of publishers) add('Publishers', name, 'News publisher', {kind:'publisher', name})
  return results
}

const normalize = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()
export function searchResults(index: SearchResult[], query: string, publisher?: string) {
  const value = normalize(query)
  if (!value && !publisher) return []
  const words = value.split(/\s+/)
  const groups = new Map<string, SearchResult[]>()
  const matches = index.flatMap(result => {
    if (publisher && (result.group !== 'News stories' || result.detail !== publisher)) return []
    const title = normalize(result.title)
    const text = normalize([result.title, result.detail, result.aliases].join(' '))
    if (!words.every(word => text.includes(word))) return []
    return [{ result, score: title === value ? 3 : title.startsWith(value) ? 2 : title.includes(value) ? 1 : 0 }]
  }).sort((a,b) => b.score - a.score)
  for (const {result} of matches) {
    const group = groups.get(result.group) ?? []
    if (group.length < (publisher ? 12 : 5)) group.push(result)
    groups.set(result.group, group)
  }
  return [...groups]
}
