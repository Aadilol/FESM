import { preference, remember } from './preferences.ts'
import { readEvents, recordOpen, recentStories } from './recent.ts'
import { EvolutionContext } from './EvolutionPanel.tsx'
import { useContext, useEffect, useMemo, useRef, useState } from 'react'
import { Newspaper } from 'lucide-react'
import { countries } from './geography.ts'
import { activity, checkpoint, changesSince, conversationChanges, week, type Visit } from './visit.ts'
import type { Snapshot, Conversation } from './topics.ts'
import type { Signal } from './emerging.ts'
import { Button, Chip, Link } from './UI.tsx'
import './visit.css'
import { EvolutionButton } from './EvolutionPanel.tsx'

const key = 'fesm-visit-v1'
const stamp = new Intl.DateTimeFormat(undefined, { month:'short', day:'numeric', hour:'numeric', minute:'2-digit' })
const name = (code: string) => countries.find(c => c.code === code)?.name ?? code
function previous(): Visit | undefined {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (Number.isSafeInteger(v?.at) && Number.isSafeInteger(v?.through) && v.through > 0 && v.through <= v.at) return v
  } catch { /* Storage may be disabled. */ }
}

export function useVisit(data: Snapshot, signals: Signal[], enabled: boolean) {
  const storage = 'fesm-recent-events'
  const [reads, setReads] = useState(() => readEvents(preference(storage), Date.now()))
  useEffect(() => {
    const raw = preference(storage)
    if (raw !== null) {
      const kept = readEvents(raw, Date.now())
      if (JSON.stringify(kept) !== raw) remember(storage, JSON.stringify(kept))
    }
  }, [])
  const recent = useMemo(() => recentStories(reads, data.news ?? [], data.asOf), [reads, data])
  function saveReads(next: typeof reads) {
    remember(storage, JSON.stringify(next))
    setReads(next)
  }
  function openedEvent(id:string, through:number) {
    saveReads(recordOpen(reads, id, through))
  }
  const [baseline, setBaseline] = useState(previous)
  const [blocked, setBlocked] = useState(false)
  const current = useMemo(() => {
    if (!enabled) return
    const visit = checkpoint(data.news ?? [], data.asOf)
    if (visit && data.discovery.asOf && data.asOf - data.discovery.asOf < 600000)
      visit.activity = activity(data.discovery.groups, signals)
    return visit
  }, [data, enabled, signals])
  const [ready, setReady] = useState(true)
  useEffect(() => {
    let hidden = 0
    function visibility() {
      if (document.hidden) hidden = Date.now()
      else if (hidden && Date.now() - hidden >= 15 * 60000) {
        setBaseline(previous())
        setReady(false)
      }
    }
    document.addEventListener('visibilitychange',visibility)
    return () => document.removeEventListener('visibilitychange',visibility)
  }, [])
  useEffect(() => {
    if (!enabled || !current || document.hidden) return
    setReady(true)
    try {
      if ((previous()?.at ?? 0) < current.at) localStorage.setItem(key, JSON.stringify(current))
    } catch { setBlocked(true) }
  }, [current, enabled])
  const items = useMemo(() => baseline && current && ready && enabled
    ? changesSince(data.news ?? [],baseline,current.at) : [], [baseline,current,ready,enabled,data])
  const conversations = useMemo(() => baseline && current && ready
    ? conversationChanges(data.discovery.groups, baseline, current) : [], [baseline,current,ready,data])
  return {recent, openedEvent, clearReads: () => saveReads([]), items, conversations, current, blocked, baseline, ready, clear:() => setBaseline(current)}
}

export function VisitPanel({visit, openStory, explore, inline}: {
  inline?: boolean
  explore: (group:Conversation) => void
  visit: ReturnType<typeof useVisit>
  openStory: (code:string, url:string) => void
}) {
  const {items, conversations, current, baseline, blocked, ready} = visit
  const total = items.length + conversations.length
  const dialog = useRef<HTMLDialogElement>(null)
  const [opened, show] = useState(false)
  const [filter, choose] = useState('All')
  const [limit, more] = useState(8)
  const statuses = opened ? [...new Set(items.map(i => i.status))] : []
  const selected = statuses.includes(filter) ? filter : 'All'
  const list = opened ? items.filter(item => selected === 'All' || item.status === selected) : []
  const label = 'Since your last visit'
  const intro = blocked ? 'Enable site storage to compare visits in this browser.' :
    !current || !ready ? 'Waiting for the next regional news snapshot.' :
    !baseline ? 'Your first visit is saved. Come back later to see which stories changed.' :
    current.at - baseline.at > week ? 'Showing the last seven days of available news.' :
    'Since ' + stamp.format(baseline.at) + ' on this browser.'
  const openDetails = useContext(EvolutionContext)
  const resume = (compact:boolean) => !!visit.recent.length && <section className="visit-preview recent-stories">
    <h2>Continue reading</h2>
    {visit.recent.slice(0, compact ? 3 : 10).map(({report, fresh}) =>
      <button key={report.eventId} onClick={() => {
        dialog.current?.close()
        openDetails(report, undefined, {resume:true})
      }}>
        <small>{fresh ? fresh + (fresh === 1 ? ' new report' : ' new reports') : 'Latest report'} · {stamp.format(report.published)}</small>
        <strong>{report.title} →</strong>
      </button>)}
    {!compact && <Button level="tertiary" onClick={visit.clearReads}>Clear reading history</Button>}
  </section>
  const preview = items.filter(item => !visit.recent.slice(0,3).some(row => row.report.eventId === item.id)).slice(0, 3)
  const changes = conversations.slice(0, 3 - preview.length)
  return <>
    {inline && <section className="visit-preview" aria-label={label}>
      <h2>{label}</h2>
      <p>{ready && baseline && current && !blocked && !total ? 'You’re caught up. No significant changes since ' + stamp.format(baseline.at) + '.' : intro}</p>
      {preview.map(item => <button key={item.id} onClick={() => openStory(item.lead.code,item.lead.url)}>
        <small>{item.status} · {name(item.lead.code)}</small>
        <strong>{item.lead.title} →</strong>
      </button>)}
      {changes.map(({group,delta,promoted}) => <button key={group.key} onClick={() => explore(group)}>
        <small>Conversation · {promoted ? 'Now strong' : delta > 0 ? 'Picking up' : 'Slowing down'}</small>
        <strong>{group.name} →</strong>
      </button>)}
    </section>}
    {inline && resume(true)}
    <button className={inline ? "visit-trigger visit-inline" : "visit-trigger"} aria-haspopup="dialog" aria-label={inline ? undefined : label + ', ' + total + ' updates'}
      title={label} onClick={() => { choose('All'); more(8); show(true); dialog.current?.showModal() }}>
      <Newspaper size={16} aria-hidden="true"/><span>{inline ? visit.recent.length ? 'All updates and reading history' : total ? 'View all updates' : 'How updates work' : label}</span>
      {!!total && <b>{total}</b>}
    </button>
    <dialog className="visit-sheet" ref={dialog} aria-labelledby="visit-heading" onClose={() => show(false)}
      onClick={e => { if (e.target === dialog.current) dialog.current.close() }}>
      <div>
        <div className="visit-heading">
          <h2 id="visit-heading">{label}</h2>
          <Button level="tertiary" onClick={() => dialog.current?.close()}>Close</Button>
        </div>
        <p>{intro}</p>
        {resume(false)}
        {current && baseline && current.at - current.through > 3600000 &&
          <p>Latest regional report seen {stamp.format(current.through)}. Newer coverage may be missing.</p>}
        {current && ready && baseline && !blocked && !total &&
          <p>You’re caught up. No significant new stories or updates in the latest sample.</p>}
        {!!conversations.length && <details>
          <summary>Conversation changes · {conversations.length}</summary>
          <p>Posts in the two hours before each visit, for conversations matched across both samples.</p>
          {conversations.map(({group,previous,promoted,delta}) => <article key={group.key}>
            <div className="visit-meta">{promoted ? 'Early to strong' : delta > 0 ? 'Picking up' : 'Slowing down'}</div>
            <button className="visit-story" onClick={() => { dialog.current?.close(); explore(group) }}>{group.name} →</button>
            <p>{previous} then · {group.recent} now</p>
          </article>)}
        </details>}
        {!!items.length && <>
          {statuses.length > 1 ? <div className="visit-filters">
            {['All',...statuses].map(status =>
              <Chip key={status} aria-pressed={selected === status} onClick={() => {choose(status);more(8)}}>
                {status} {status === 'All' ? items.length : items.filter(i => i.status === status).length}
              </Chip>)}
          </div> : <p>{items.length} {items.length === 1 ? 'story' : 'stories'} · Ranked by significance</p>}
          {list.slice(0,limit).map(item => <article key={item.id}>
            <div className="visit-meta">{item.status} · {name(item.lead.code)}</div>
            <button className="visit-story" onClick={() => {
              dialog.current?.close()
              openStory(item.lead.code,item.lead.url)
            }}>{item.lead.title}&nbsp;→</button>
            <p>{item.fresh.length} new {item.fresh.length === 1 ? 'report' : 'reports'} · {item.count} {item.count === 1 ? 'publisher' : 'publishers'}
              {item.status !== 'New' && item.added > 0 && ' (+' + item.added + ')'}
              {!!item.spread.length && ' · Now includes ' + item.spread.map(name).join(', ')}</p>
            <Link href={item.lead.url}>{item.lead.source} ↗</Link> · {stamp.format(item.lead.published)}
            <EvolutionButton report={item.lead} before={() => dialog.current?.close()}/>
          </article>)}
          {list.length > limit && <Button onClick={() => more(limit+8)}>Show more</Button>}
        </>}
        {!!total && <Button level="primary" onClick={() => { visit.clear(); dialog.current?.close() }}>Mark all caught up</Button>}
        <details><summary>How updates work</summary>
          <p>Across all regions, we compare reports first seen since your last live visit. New stories need two publishers or a high impact signal. Gaining coverage means at least two more publishers brought the total to three or more. New countries reflect locations in reporting. More coverage alone doesn’t confirm a change on the ground.</p>
          <p>We show up to five conversations that moved from early to strong or changed by at least three posts and 50%. Comparisons stay in this browser. A return after 15 minutes away starts a new visit.</p>
          <p>Opening a headline shows that event on the seven-day globe with filters cleared. Closing this panel keeps the list available for this visit.</p>
        </details>
      </div>
    </dialog>
  </>
}
