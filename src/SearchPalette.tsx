import { useId, useMemo, useState, type RefObject, type KeyboardEvent } from 'react'
import { searchIndex, searchResults, type SearchResult } from './search.ts'
import { publisherName, type NewsReport } from './news.ts'
import type { Conversation, Snapshot, Story } from './topics.ts'

export function SearchPalette({ panelRef, data, reports, posts, picker, query, onQuery, onToggle, onClose, onOpen, onTrace }: {
  panelRef: RefObject<HTMLElement | null>
  data: Snapshot
  reports: NewsReport[]
  posts: Story[]
  picker: boolean
  query: string
  onQuery: (value: string) => void
  onToggle: () => void
  onClose: () => void
  onOpen: (target: SearchResult['destination']) => void
  onTrace: (group: Conversation) => void
}) {
  const id = useId()
  const [index, select] = useState(-1)
  const [publisher, setPublisher] = useState<string>()
  const catalog = useMemo(() => searchIndex(data, publisher ? reports.filter(report => publisherName(report.source) === publisher) : reports, posts),
    [data, reports, posts, publisher])
  const matches = searchResults(catalog, query, publisher)
  const groups = picker ? [['Conversations', data.discovery.groups
    .filter(g => g.name.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 8)
    .map(group => ({ title:group.name, detail:group.stories.length + ' posts', group:'Conversations',
      destination:{kind:'conversation', group} }))]] as [string, SearchResult[]][] : matches
  const results = groups.flatMap(([, rows]) => rows)

  function open(result: SearchResult) {
    const target = result.destination
    if (picker && target.kind === 'conversation') onTrace(target.group)
    else if (target.kind === 'publisher') {
      setPublisher(target.name)
      onQuery('')
      select(-1)
      document.getElementById(id)?.focus()
    } else onOpen(target)
  }

  function keyboard(event: KeyboardEvent<HTMLInputElement>) {
    if (!results.length) return
    if (event.key === 'Enter') {
      event.preventDefault()
      open(results[Math.max(0, index)] ?? results[0])
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const next = index < 0 ? (event.key === 'ArrowDown' ? 0 : results.length - 1)
        : (index + (event.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length
      select(next)
      document.getElementById(id + '-' + next)?.scrollIntoView({block:'nearest'})
    }
  }

  return <section ref={panelRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Search" className="search universal-search">
    <div className="search-tools">
      <button onClick={onClose}>Close</button>
      <button onClick={() => { setPublisher(undefined); select(-1); onToggle(); document.getElementById(id)?.focus() }}>
        {picker ? 'Search all' : 'Trace a conversation'}
      </button>
    </div>
    {publisher && <button onClick={() => { setPublisher(undefined); select(-1); document.getElementById(id)?.focus() }}>
      {publisher} · Clear publisher
    </button>}
    <input id={id} type="search" role="combobox" aria-autocomplete="list" aria-label={picker ? 'Find a conversation' : 'Search FESM'}
      placeholder={picker ? 'Find a conversation' : 'Search places, stories and topics'}
      aria-controls={id + '-results'} aria-expanded={!!results.length}
      aria-activedescendant={results[index] ? id + '-' + index : undefined}
      value={query} onKeyDown={keyboard} onChange={event => { onQuery(event.target.value); select(-1) }} />
    {!results.length && <p role="status">{!query.trim() && !picker && !publisher
      ? 'Try a country, headline, topic or publisher.'
      : 'No matches in the available coverage. Try a shorter search.'}</p>}
    <div id={id + '-results'} role="listbox" aria-label="Search results">
      {groups.filter(([, rows]) => rows.length).map(([label, rows]) => <div key={label} role="group" aria-label={label}>
        <h2 aria-hidden>{label}</h2>
        {rows.map(result => {
          const row = results.indexOf(result)
          return <button key={row} id={id + '-' + row} role="option" aria-selected={row === index}
            onClick={() => open(result)}>
            <span>{result.title}{result.destination.kind === 'post' ? ' ↗' : ''}</span>
            <small>{result.detail}</small>
          </button>
        })}
      </div>)}
    </div>
  </section>
}
