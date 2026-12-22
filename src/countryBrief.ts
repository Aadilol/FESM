import { publisherName, type NewsReport, type EventStory } from './news.ts'

export function perspective(report: NewsReport) {
  if (report.local || report.publisherCountry === report.code) return 'Local'
  return report.publisherCountry ? 'International' : 'Unknown'
}

export function countryBrief(events: EventStory[]) {
  const reports = events.flatMap((event) => event.reports)
  const coverage: Record<'Local' | 'International' | 'Unknown', NewsReport[]> = {
    Local: [],
    International: [],
    Unknown: [],
  }
  const categories = new Map<string, number>()
  const paired: NewsReport[][] = []
  const emerging: EventStory[] = []
  for (const event of events) {
    const beat = event.lead.category
    categories.set(beat, (categories.get(beat) ?? 0) + 1)
    const local = event.reports.find((r) => perspective(r) === 'Local')
    const abroad = event.reports.find((r) => perspective(r) === 'International')
    if (local && abroad) paired.push([local, abroad])
    if (event.recent >= 2 && event.recent > event.prior && event.factors.Momentum > 0)
      emerging.push(event)
  }
  for (const r of reports) coverage[perspective(r)].push(r)
  for (const list of Object.values(coverage)) list.sort((a, b) => b.published - a.published)
  return {
    publishers: new Set(reports.map((r) => publisherName(r.source))).size,
    categories: [...categories].sort((a, b) => b[1] - a[1]),
    coverage,
    paired,
    emerging: emerging.sort((a, b) => b.recent - b.prior - (a.recent - a.prior)),
    shared: events.filter((e) => e.shared),
  }
}
