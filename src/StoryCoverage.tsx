import { countries } from './geography.ts'
import { publisherName, weights, type EventStory } from './news.ts'
import { Disclosure, Link } from './UI.tsx'

const countryName = (code?: string) => countries.find(c => c.code === code)?.name ?? code ?? 'Unknown'

export function StoryCoverage({story}: {story: EventStory}) {
  const { lead, reports, publishers } = story
  const anchor =
    reports.find((p) => p.confidence === 'High') ??
    reports.find((p) => p.confidence === 'Medium') ??
    lead
  const impacts = new Map(
    reports.flatMap((p) => (p.affected ?? []).map((a) => [a.code, { ...a, report: p }] as const)),
  )
  const outlets = new Map(reports.map((p) => [publisherName(p.source), countryName(p.publisherCountry)]))
  return <>
      {story.shared && (
        <Disclosure title={'International coverage · ' + story.shared.codes.length + ' countries'}>
          <p>
            <strong>{story.shared.codes.map(countryName).join(' · ')}</strong>
          </p>
          <p>
            {story.shared.reports.length} reports · {story.shared.publishers}{' '}
            {story.shared.publishers === 1 ? 'publisher' : 'publishers'}
          </p>
          <p>Possible shared event · {story.shared.reasons.join(' · ')}</p>
          <p>Publication order across event locations</p>
          {story.shared.reports.map((r) => (
            <p key={r.url}>
              <strong>{countryName(r.code)}</strong> ·{' '}
              {new Date(r.published).toLocaleString(undefined, {
                month: 'short',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })}
              <br />
              <Link href={r.url}>
                {r.source} · {r.title} ↗
              </Link>
            </p>
          ))}
        </Disclosure>
      )}
      <Disclosure
        title={'Location · ' + (anchor.confidence ? anchor.confidence + ' confidence' : 'Evidence')}
      >
        <p>
          <strong>Event</strong> · {countryName(anchor.code)}
          {anchor.place !== countryName(anchor.code) ? ' · ' + anchor.place : ''}
        </p>
        <p>
          {anchor.reason ?? anchor.basis} · {anchor.basis.includes('GeoNames') ? 'GeoNames · ' : ''}
          <Link href={anchor.url}>{anchor.source} ↗</Link>
        </p>
        {anchor.context && <p>{anchor.context}</p>}
        <p>
          <strong>Publisher bases</strong>
        </p>
        {[...outlets].map(([name, base]) => (
          <p key={name}>
            {name} · {base}
          </p>
        ))}
        {[...impacts.values()].map((a) => (
          <p key={a.code}>
            <strong>Also affected · {countryName(a.code)}</strong>
            <br />
            {a.evidence} <Link href={a.report.url}>{a.report.source} ↗</Link>
          </p>
        ))}
      </Disclosure>
      <Disclosure title="Why it ranks">
        <dl className="rank-detail">
          {(Object.keys(weights) as (keyof typeof weights)[]).map((key) => (
            <div key={key}>
              <dt>{key}</dt>
              <dd>
                <meter min={0} max={weights[key]} value={story.factors[key]} aria-label={key} />
                {story.factors[key]}/{weights[key]}
              </dd>
            </div>
          ))}
        </dl>
        {story.decay > 0 && <p>−{story.decay} points for age beyond 24 hours.</p>}
        <p>
          {publishers} {publishers === 1 ? 'publisher' : 'publishers'} · {story.markets} known publisher{' '}
          {story.markets === 1 ? 'country' : 'countries'}.
        </p>
        <p>
          New publishers in the last{' '}
          {story.spanHours === 0.5 ? '30 minutes' : story.spanHours + ' hours'} compared with the
          previous interval · {story.recent} vs {story.prior}.
        </p>
        <p>
          Impact uses headline cues and WHO bulletins. Identical headlines earn no extra coverage or
          momentum.
        </p>
      </Disclosure>
      {reports.length > 1 && (
        <Disclosure
          title={
            reports.length +
            ' reports · ' +
            publishers +
            (publishers === 1 ? ' publisher' : ' publishers')
          }
        >
          {reports.length > 1 && <p>Coverage in publication order · Selected window</p>}
          {reports.length > 1 &&
            reports.map((p) => (
              <Link key={p.url} href={p.url}>
                {new Date(p.published).toLocaleString(undefined, {
                  month: 'short',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}{' '}
                · {publisherName(p.source)}
                {p.local ? ' · Local' : ''} · {p.title} ↗
              </Link>
            ))}
        </Disclosure>
      )}
  </>
}
