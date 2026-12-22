import { useState } from 'react'
import { summarizeHealth, sourceState } from './health.ts'
import { ageText, offline } from './pulse.ts'
import type { Snapshot } from './topics.ts'

export function SourceHealth({ data, error, refresh }: {
  data: Snapshot; error: boolean; refresh: () => void
}) {
  const now = offline ? data.asOf : Date.now()
  const { rows, current, issues, last, label } = summarizeHealth(data, now)
  const [filter, setFilter] = useState('All')
  const [query, search] = useState('')
  const shown = rows.filter(row => (filter === 'All' || filter === row.group ||
    (filter === 'Issues' && issues.includes(row))) &&
    row.name.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => Number(issues.includes(b)) - Number(issues.includes(a)) || a.name.localeCompare(b.name))
  return <div className="source-health">
    <h2>Source health</h2>
    <p>{current.length} of {rows.length} feeds current · {issues.length} with issues</p>
    <p>{offline ? 'Saved snapshot' : error ? 'Connection lost. Showing cached data.' :
      label === 'Delayed' ? 'Updates are delayed. Showing the latest stored posts.' :
      last ? 'Last successful fetch ' + ageText(last, now) : 'Waiting for the first fetch.'}</p>
    {!offline && data.health?.cycle !== undefined && <p>Collector · {data.health.cycle ? ageText(data.health.cycle, now) : 'Waiting for first cycle'}</p>}
    <p>Topic indexing · {data.discovery.state}</p>
    {!offline && <button onClick={refresh}>Refresh status</button>}
    <input type="search" placeholder="Find a feed" aria-label="Find a feed" value={query}
      onChange={e => search(e.target.value)} />
    <div>{['All', 'Issues', 'Primary', 'Regional'].map(item =>
      <button key={item} aria-pressed={filter === item} onClick={() => setFilter(item)}>{item}</button>)}</div>
    {!shown.length && <p>{filter === 'Issues' && !issues.length ? 'No feed issues.' : 'No matches. Try another name or filter.'}</p>}
    {shown.map(row => <article key={row.group + row.name}>
      <strong>{row.name}</strong><span>{row.error || sourceState(row, now)}</span>
      <p>{row.group} · {row.count} {row.count === 1 ? 'post' : 'posts'} · {row.lastSuccess ? 'Fetched ' + ageText(row.lastSuccess, now) : 'No successful fetch'}</p>
      {row.error && !offline && <p>{row.nextCheck > now ? 'Retry due in ' + Math.ceil((row.nextCheck-now)/60000) + ' min' : 'Retry due'}</p>}
    </article>)}
  </div>
}
