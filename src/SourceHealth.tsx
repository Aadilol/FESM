import { Chip, Disclosure } from './UI.tsx'
import { useState } from 'react'
import { summarizeHealth, sourceState } from './health.ts'
import { ageText, offline } from './pulse.ts'
import type { Snapshot } from './topics.ts'

export function SourceHealth({ data, error, refresh }: {
  data: Snapshot; error: boolean; refresh: () => void
}) {
  const now = offline || error ? data.asOf : Date.now()
  const { rows, current, issues, last, label, collector, delayed, failed, overdue, pending } = summarizeHealth(data, now)
  const [filter, setFilter] = useState('All')
  const [query, search] = useState('')
  const cached = offline || error
  const waiting = delayed || collector === 'Starting'
  const groups = { All: rows, Failed: failed, Overdue: overdue, Pending: pending,
    Primary: rows.filter(r => r.group === 'Primary'), Regional: rows.filter(r => r.group === 'Regional') }
  const shown = (groups[filter as keyof typeof groups] ?? rows)
    .filter(row => row.name.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => Number(!!b.error) - Number(!!a.error) ||
      Number(issues.includes(b)) - Number(issues.includes(a)) || a.name.localeCompare(b.name))
  const cycle = data.health?.cycle
  const note = offline ? 'Saved snapshot. Counts reflect the time it was saved.'
    : error ? (data.asOf ? 'Connection lost. These are the last known feed results.' : 'No feed results yet. Check your connection and refresh.')
    : delayed ? 'Collection is interrupted. Overdue feeds missed a scheduled check. Only failed feeds returned an error on their last attempt.'
    : collector === 'Starting' ? 'Waiting for the first collection cycle.'
    : label === 'Delayed' ? 'No recent successful fetches. Check feed errors and schedules below.'
    : failed.length ? 'Collection continues. Failed feeds retry independently.'
    : overdue.length ? 'Some scheduled checks are late. Their last requests did not report errors.'
    : pending.length ? 'Waiting for initial feed checks.' : 'All scheduled checks are current.'
  return <div className="source-health">
    <h2>Source health</h2>
    <div className="collector-summary" role="status">
      <strong>{offline ? 'Saved snapshot' : error ? 'Collector status unavailable' : 'Collector · ' + collector}</strong>
      <p>{note}</p>
      {!cached && !!cycle && <small>Last completed cycle · {ageText(cycle, now)}</small>}
      {!cached && !!last && <small>Last successful fetch · {ageText(last, now)}</small>}
      <small>Topic indexing · {data.discovery.state}</small>
    </div>
    {data.discovery.mix && <Disclosure title="Conversation sample">
      <p>{data.discovery.scanned.toLocaleString()} posts in the last 24 hours. The sample rotates across feeds and communities.</p>
      <ul>{Object.entries(data.discovery.mix).sort((a, b) => b[1] - a[1]).map(([name, count]) =>
        <li key={name}>{name} · {count.toLocaleString()} posts</li>)}</ul>
    </Disclosure>}
    <div className="health-actions">
      <strong>{current.length} of {rows.length} feeds current</strong>
      {!offline && <button onClick={refresh}>Refresh data</button>}
    </div>
    <input type="search" placeholder="Find a feed" aria-label="Find a feed" value={query}
      onChange={e => search(e.target.value)} />
    <div className="health-filters" role="group" aria-label="Filter feeds">
      {Object.entries(groups).map(([item, entries]) =>
        <Chip key={item} aria-pressed={filter === item} onClick={() => setFilter(item)}>
          {item} {entries.length}
        </Chip>)}
    </div>
    {!shown.length && <p>{!query && filter === 'Failed' ? 'No feed errors recorded.'
      : !query && filter === 'Overdue' ? 'No overdue checks.' : 'No matches. Try another name or filter.'}</p>}
    {shown.map(row => <article key={row.group + row.name}>
      <strong>{row.name}</strong>
      <span>{row.error ? 'Failed' : sourceState(row, now)}</span>
      {row.error && <p>Last error · {row.error}</p>}
      <p>{row.group} · {row.count} {row.count === 1 ? 'post' : 'posts'} · {row.lastSuccess ? 'Fetched ' + ageText(row.lastSuccess, now) : 'No successful fetch'}</p>
      {row.error && !cached && <p>{waiting ? 'Retry awaits collection' : row.nextCheck > now
        ? 'Retry due in ' + Math.ceil((row.nextCheck-now)/60000) + ' min' : 'Retry due'}</p>}
    </article>)}
  </div>
}
