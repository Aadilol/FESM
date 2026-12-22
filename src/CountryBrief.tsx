import { Share } from './Share.tsx'
import type { countryBrief } from './countryBrief.ts'
import { publisherName, type EventStory, type NewsReport } from './news.ts'
import { Disclosure, Link } from './UI.tsx'
import { countries } from './geography.ts'
import { useState } from 'react'

const label = (s: string) => (s === 'World' ? 'Conflict & safety' : s)
const count = (n: number, word: string) => n + ' ' + word + (n === 1 ? '' : 's')
function Source({ report: r }: { report: NewsReport }) {
  return (
    <p>
      <small>
        {publisherName(r.source)} ·{' '}
        {new Date(r.published).toLocaleString(undefined, {
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })}
      </small>
      <Link href={r.url}>{r.title} ↗</Link>
    </p>
  )
}
export function CountryBrief({
  summary,
  events,
  hours,
  scope,
  select,
  filters,
}: {
  summary: ReturnType<typeof countryBrief>
  events: EventStory[]
  hours: number
  scope: string
  select: (s: string) => void
  filters: string[]
}) {
  const [side, show] = useState<'Local' | 'International' | 'Unknown'>('Local')
  const { categories, coverage, paired, emerging, publishers, shared } = summary
  const current = coverage[side].length
    ? side
    : coverage.Local.length
      ? 'Local'
      : coverage.International.length
        ? 'International'
        : 'Unknown'
  const span = events[0].spanHours === 0.5 ? '30 minutes' : '3 hours'
  const [top, volume] = categories[0]
  const change = (s: string) => select(scope === s ? '' : s)
  return (
    <section className="country-brief" aria-label="Country briefing">
      <small>Country briefing · {hours === 168 ? '7D' : hours + 'H'}</small>
      <h3>
        {events.length === 1
          ? 'One event in view'
          : categories[1]?.[1] === volume
            ? 'Several subjects share the lead'
            : label(top) + ' leads coverage'}
      </h3>
      <p>
        {count(volume, 'event')} in {label(top).toLowerCase()} · {count(publishers, 'publisher')} across{' '}
        {count(events.length, 'event')}
      </p>
      {!!filters.length && <p>Filtered by {filters.join(', ')}</p>}
      <Share country={events[0].lead.code} title={countries.find(c => c.code === events[0].lead.code)?.name + ' · FESM country briefing'} />
      <div className="beats" aria-label="Filter events by category">
        {categories.map(([beat, n]) => (
          <button key={beat} aria-pressed={scope === beat} onClick={() => change(beat)}>
            {label(beat)}
            <span aria-hidden="true">
              {Array.from({ length: Math.max(1, Math.round((8 * n) / volume)) }, (_, i) => (
                <i key={i} />
              ))}
            </span>
            {n}
          </button>
        ))}
      </div>
      <h4>Emerging events</h4>
      {emerging.length ? (
        <button
          className="brief-choice"
          aria-pressed={scope === 'Emerging'}
          onClick={() => change('Emerging')}
        >
          {emerging[0].lead.title}
          <small>
            {emerging[0].recent} new publishers in {span} · {emerging[0].prior} prior
          </small>
          Show {count(emerging.length, 'rising event')}
        </button>
      ) : (
        <p>No events met the growth threshold in the last {span}.</p>
      )}
      {shared.length > 0 && (
        <button
          className="brief-choice"
          aria-pressed={scope === 'Cross-border'}
          onClick={() => change('Cross-border')}
        >
          Cross-border · {shared.length}
          <small>
            {[...new Set(shared.flatMap((s) => s.shared!.codes))]
              .filter((c) => c !== events[0].lead.code)
              .map((code) => countries.find((c) => c.code === code)?.name ?? code)
              .join(' · ')}
          </small>
        </button>
      )}
      <h4>Reporting by origin</h4>
      <div className="brief-sides">
        {(['Local', 'International', 'Unknown'] as const).map((k) =>
          k === 'Unknown' && !coverage[k].length ? null : coverage[k].length ? (
            <button key={k} aria-pressed={current === k} onClick={() => show(k)}>
              {k} · {coverage[k].length}
            </button>
          ) : (
            <span key={k}>{k} · 0</span>
          ),
        )}
      </div>
      {coverage[current].slice(0, 2).map((r) => (
        <Source key={r.url} report={r} />
      ))}
      {coverage[current].length > 2 && (
        <Disclosure title="More reports">
          {coverage[current].slice(2).map((r) => (
            <Source key={r.url} report={r} />
          ))}
        </Disclosure>
      )}
      {paired.length > 0 && (
        <Disclosure title={'Compare coverage · ' + paired.length}>
          {paired.map((pair) => (
            <div key={pair[0].url}>
              <h4>Local</h4>
              <Source report={pair[0]} />
              <h4>International</h4>
              <Source report={pair[1]} />
            </div>
          ))}
        </Disclosure>
      )}
      <Disclosure title="How to read this">
        <p>
          Bars count events by lead category. Select a bar to narrow the story list. Reporting counts
          individual reports. Local includes domestic publishers and local editions. Unknown means the
          publisher base is unavailable.
        </p>
        <p>
          Emerging events need at least two new publishers, more than the previous {span}, and distinct
          headlines. Counts reflect the selected feeds and time window.
        </p>
      </Disclosure>
    </section>
  )
}
