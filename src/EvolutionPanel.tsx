import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { countries } from './geography.ts'
import { milestones, type Evidence, type Milestone } from './evolution.ts'
import { reportKey, type EventStory, type NewsReport } from './news.ts'
import { Button, Link } from './UI.tsx'
import { stamp } from './TimeMachine.tsx'
import { offline, savedStoryHistory } from './pulse.ts'
import { StoryCoverage } from './StoryCoverage.tsx'
import { Media } from './Card.tsx'
import { IntelligenceTabs, views, type IntelligenceView } from './Intelligence.tsx'
import { PinsContext } from './Pinned.tsx'
import { usePanelTransition } from './usePanelTransition.ts'
import { Narrative } from './Narrative.tsx'
import './evolution.css'

export type StoryOptions = {
  opener?: HTMLElement
  resume?: boolean
  edition?: number
  story?: EventStory
  onCountry?: () => void
  updateSummary?: string
}

export const EvolutionContext = createContext<(report: NewsReport, at?: number, options?: StoryOptions) => void>(() => {})
const country = (code:string) => countries.find(c => c.code === code)?.name ?? code
const count = (n:number, noun:string) => n + ' ' + noun + (n === 1 ? '' : 's')

export function EvolutionButton({report, before, at, edition}: {report:NewsReport; edition?:number; before?:()=>void; at?:number}) {
  const open = useContext(EvolutionContext)
  return <Button className="evolution-open" aria-haspopup="dialog"
    onClick={event => {before?.(); open(report, at, {edition, opener:event.currentTarget})}}>Story details</Button>
}

type Props = StoryOptions & {
  onResumed: (id:string, at:number) => void
  inferred?: boolean
  narrative?: React.ReactNode
  report: NewsReport
  at: number
  close: () => void
  rewind: (point: Evidence, at:number) => void
  frameFor: (point: Evidence) => number | undefined
}
export function EvolutionPanel({report, at, opener, inferred, onResumed, resume, close, rewind, frameFor, story, narrative, onCountry, updateSummary}: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const tracked = !!report.eventId && !offline
  const cached = offline && report.eventId && Object.hasOwn(savedStoryHistory, report.eventId)
    ? savedStoryHistory[report.eventId] : undefined
  const hasTimeline = tracked || !!cached?.some(row => row.observed <= at && row.published <= at)
  const [view, setView] = useState<IntelligenceView>(resume && hasTimeline ? 'Timeline' : 'Overview')
  const [broken, failImage] = useState(false)
  const pins = useContext(PinsContext)
  const isPinned = !!pins?.hasStory(report)
  const available = views.filter(name => name === 'Overview' || name === 'Coverage' ||
    (name === 'Perspectives' && (hasTimeline || !!narrative)) || (name === 'Timeline' && hasTimeline))
  const image = report.image ?? story?.reports.find(item => item.image)?.image
  const dismiss = usePanelTransition(dialog, {opener,modal:true})
  function closePanel(after?: () => void) {
    dismiss(() => {
      dialog.current?.close()
      after?.()
    })
  }

  return <dialog className="evolution story-detail" ref={dialog} aria-labelledby="story-detail-title"
    onCancel={event => {event.preventDefault(); closePanel()}}
    onClose={close} onClick={event => { if (event.target === dialog.current) closePanel() }}>
    <div>
      <div className="evo-header">
        <span>Story details</span>
        <div className="story-panel-actions">
          {pins && <Button aria-pressed={isPinned} onClick={() => pins.toggleStory(report,at)}>
            {isPinned ? 'Unpin story' : 'Pin story'}
          </Button>}
          <Button level="tertiary" autoFocus onClick={() => closePanel()}>Close</Button>
        </div>
      </div>
      <div className="story-detail-heading">
        <p>{country(report.code)} · {report.source} · {stamp.format(report.published)}</p>
        <h2 id="story-detail-title">{report.title}</h2>
      </div>
      {updateSummary && <p className="story-pin-update">{updateSummary} since you last opened this story</p>}
      <IntelligenceTabs view={view} change={setView} available={available}/>
      {view === 'Overview' && <section>
        {image && !broken && <div className="story-detail-media"><Media url={image} fail={() => failImage(true)}/></div>}
        {story && <p>{count(story.reports.length, 'report')} · {count(story.publishers, 'publisher')}</p>}
        {report.context && <p>{report.context}</p>}
        <div className="story-detail-actions">
          <Link className="action primary" href={report.url}>Read original article ↗</Link>
          {onCountry && <Button level="tertiary" onClick={() => closePanel(onCountry)}>Explore country →</Button>}
        </div>
      </section>}
      {view !== 'Overview' && <section aria-label={view}>
        {view === 'Coverage' && story && <StoryCoverage story={story}/>}
        {((hasTimeline && (view === 'Timeline' || view === 'Perspectives')) ||
          (tracked && view === 'Coverage' && !story)) &&
          <StoryTimeline cached={cached} view={view} onResumed={onResumed} resume={resume} report={report} at={at} frameFor={frameFor}
          rewind={(point, time) => closePanel(() => rewind(point, time))}/>}
        {view === 'Perspectives' && narrative && <>{inferred && <p>Similar headlines may describe a different event.</p>}<h3>{inferred ? 'Possible related conversation' : 'Related conversation'}</h3>{narrative}</>}

      </section>}
    </div>
  </dialog>
}

function StoryTimeline({cached, view, report, at, rewind, frameFor, resume, onResumed}: Pick<Props, 'onResumed' | 'resume' | 'report' | 'at' | 'rewind' | 'frameFor'> & {view: IntelligenceView; cached?: Evidence[]}) {
  const [steps, setSteps] = useState<Milestone[]>()
  const [failed, fail] = useState(false)
  const [attempt, retry] = useState(0)
  const [selected, select] = useState(0)
  const [sortLatest, reverse] = useState(!!resume)
  useEffect(() => {
    function show(rows: Evidence[]) {
      const timeline = milestones(rows,at)
      if (resume && timeline.length) {
        select(timeline.length - 1)
        if (!offline) onResumed(report.eventId!, at)
      }
      setSteps(timeline)
    }
    if (cached) {
      show(cached)
      return
    }
    if (offline) return
    const controller = new AbortController()
    fail(false)
    fetch('/api/evolution?event=' + encodeURIComponent(report.eventId!) + '&at=' + at, {
      signal:AbortSignal.any([controller.signal,AbortSignal.timeout(10000)])
    }).then(async result => {
      if (!result.ok) throw Error()
      const rows: Evidence[] = await result.json()
      if (!controller.signal.aborted) show(rows)
    }).catch(() => {if (!controller.signal.aborted) fail(true)})
    return () => controller.abort()
  }, [report.eventId,at,attempt,cached])
  const rows = steps?.flatMap(step => step.reports) ?? []
  const last = steps?.at(-1)
  const total = steps?.reduce((sum,s) => sum+s.reports.length,0) ?? 0
  const minutes = steps && last ? Math.floor((last.through - steps[0].lead.published)/60000) : 0
  const span = minutes >= 1440 ? count(Math.floor(minutes/1440),'day') :
    minutes >= 60 ? count(Math.floor(minutes/60),'hour') : count(minutes,'minute')
  const ordered = sortLatest ? steps?.slice().reverse() : steps
  return <>
        <p className="evo-label">Through {stamp.format(at)}</p>
        {cached && <p>Report history included in this snapshot.</p>}
        {failed ? <p role="alert">Couldn’t load this event. <Button onClick={() => retry(attempt+1)}>Try again</Button></p>
          : !steps ? <p role="status" className="loading">Loading reports <b/></p>
          : !last ? <p>No matching reports remain for this time. Reopen the story on the live globe.</p>
          : view === 'Perspectives' ? new Set(rows.map(r => r.source)).size < 2
            ? <p>{cached ? 'Only one source in this snapshot.' : 'Only one source so far.'} Comparing perspectives requires at least two.</p>
            : <><h3>Reporting by publisher</h3><p>These patterns describe headline wording, not publisher intent.</p><Narrative posts={rows} asOf={at} expanded/></>
          : view === 'Coverage' ? rows.map(r => <p key={r.url}><Link href={r.url}>{r.source} · {r.title} ↗</Link></p>)
          : <>
          <div className="evo-stats">
            <span>{count(total,'report')}</span>
            <span>{count(last.publishers,'publisher')}</span>
            <span>{last.countries.length} {last.countries.length === 1 ? 'country' : 'countries'}</span>
          </div>
          <p>{total === 1 ? (cached ? 'One report in this snapshot.' : 'One report so far. Check back as coverage develops.') :
            minutes > 0 ? 'The first and latest reports were published about ' + span + ' apart.' :
            'These reports were published less than a minute apart.'}</p>
          {total > steps.length && <p>Related reports are grouped into milestones. Open a milestone to see each report.</p>}
          <div className="evo-tools">
            <strong>{count(steps.length,'milestone')}</strong>
            {steps.length > 1 && <Button level="tertiary" onClick={() => {
              select(sortLatest ? 0 : steps.length-1)
              reverse(!sortLatest)
            }}>
              {sortLatest ? 'Show oldest first' : 'Show latest first'}
            </Button>}
          </div>
          <ol>{ordered?.map((step,i) => {
            const index = sortLatest ? steps.length-1-i : i
            const active = selected === index
            const frame = frameFor(step.lead)
            return <li key={step.lead.url} data-active={active}>
              <button className="evo-step" aria-expanded={active} onClick={() => select(active ? -1 : index)}>
                <span className="evo-label">{active ? '−' : '+'} {stamp.format(step.lead.published)} · {step.label}</span>
                <strong>{step.lead.title}</strong>
                <span>{step.lead.source}{reportKey(step.lead.url) === reportKey(report.url) && ' · Currently viewing'}</span>
                <span>{country(step.lead.code)} · {count(step.reports.length,'report')} · {count(step.publishers,'publisher')} so far</span>
                {last.publishers > 1 && <span className="evo-blocks" aria-hidden="true">
                  {Array.from({length:step.publishers},(_,n) =>
                    <i key={n} data-new={n >= step.publishers-step.added}/>)}
                </span>}
              </button>
              {active && <div className="evo-body">
                {step.countries.length > 1 && <><div className="evo-label">Event locations</div>
                <p>{step.countries.map(country).join(' · ')}</p></>}
                <p>First seen by FESM {stamp.format(step.lead.observed)}.</p>
                {frame && <Button onClick={() => rewind(step.lead, frame)}>
                  View globe at {stamp.format(frame)} →
                </Button>}
                <div className="evo-label">Published reports{step.through !== step.lead.published && ' through ' + stamp.format(step.through)}</div>
                {step.reports.map(r => <Link key={r.url} href={r.url}>
                  <span>{r.source} · {stamp.format(r.published)}</span>
                  {r === step.lead ? 'Read original report' : r.title} ↗
                </Link>)}
              </div>}
            </li>
          })}</ol>
          <details><summary>How milestones work</summary>
            <p>Each square represents one publisher. Filled squares mark publishers appearing for the first time in that step.</p>
            <p>We group linked reports for up to 30 days. A first location beyond the original country, a third publisher or a distinct headline at least two hours after the previous milestone starts a new step. Related reports stay together. Counts include the whole step.</p>
            <p>Locations and event links are inferred and can change. First report means the earliest publication in the available sample. Globe links use a snapshot near the time FESM collected the report, within your selected range.</p>
          </details>
        </>}
  </>
}
