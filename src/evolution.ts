import { publisherName, reportKey, type NewsReport } from './news.ts'

export type Evidence = Pick<NewsReport, 'title'|'published'|'url'|'source'|'code'> & { observed: number }
export type Milestone = {
  lead: Evidence
  reports: Evidence[]
  label: string
  publishers: number
  added: number
  countries: string[]
  through: number
}

const terms = (title:string) => new Set(title.toLowerCase().match(/[\p{L}\d]+/gu) ?? [])
function repeated(a: Set<string>, b: Set<string>) {
  if (!a.size || !b.size) return false
  const same = [...a].filter(word => b.has(word)).length
  return same / Math.max(a.size,b.size) >= 0.84 &&
    [...a,...b].every(word => !/\d/.test(word) || (a.has(word) && b.has(word)))
}

// Each step is a contiguous interval. Repeated coverage remains accessible as evidence.
export function milestones(input: Evidence[], at: number) {
  const reports = input.filter(r => r.observed <= at && r.published <= at && /^https?:\/\//i.test(r.url))
    .sort((a,b) => a.published-b.published || a.observed-b.observed || a.url.localeCompare(b.url))
  const steps: Milestone[] = []
  const urls = new Set<string>(), countries = new Set<string>(), publishers = new Set<string>()
  const headlines: Set<string>[] = []
  for (const r of reports) {
    const url = reportKey(r.url)
    if (urls.has(url)) continue
    urls.add(url)
    const publisher = publisherName(r.source)
    const newCountry = !countries.has(r.code)
    const newPublisher = !publishers.has(publisher)
    const words = terms(r.title)
    const distinct = !headlines.some(other => repeated(words,other))
    if (distinct) headlines.push(words)
    const last = steps.at(-1)
    const label = !last ? 'First report' : newCountry ? 'New country' :
      distinct && r.published - last.lead.published >= 2 * 3600000 ? 'Later reporting' :
      newPublisher && publishers.size === 2 ? 'Third publisher' : ''
    if (label) steps.push({lead:r, reports:[], label, publishers:0, added:0, countries:[], through:r.published})
    const step = steps.at(-1)!
    publishers.add(publisher)
    countries.add(r.code)
    step.reports.push(r)
    step.added += Number(newPublisher)
    step.publishers = publishers.size
    step.countries = [...countries]
    step.through = r.published
  }
  return steps
}
