import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { countries } from './geography.ts'
import { milestones, type Evidence, type Milestone } from './evolution.ts'
import type { NewsReport } from './news.ts'
import { Button, Link } from './UI.tsx'
import { stamp } from './TimeMachine.tsx'
import { offline } from './pulse.ts'
import './evolution.css'

export const EvolutionContext = createContext<(report:NewsReport, at?:number) => void>(() => {})
const country = (code:string) => countries.find(c => c.code === code)?.name ?? code
const count = (n:number, noun:string) => n + ' ' + noun + (n === 1 ? '' : 's')

export function EvolutionButton({report, before, at}: {report:NewsReport; before?:()=>void; at?:number}) {
  const open = useContext(EvolutionContext)
  if (!report.eventId || offline) return null
  return <Button className="evolution-open" aria-haspopup="dialog"
    onClick={() => {before?.(); open(report, at)}}>Story evolution</Button>
}

type Props = {
  report: NewsReport
  at: number
  close: () => void
  rewind: (point: Evidence, at:number) => void
  frameFor: (point: Evidence) => number | undefined
}
export function EvolutionPanel({report,at,close,rewind,frameFor}: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [steps, setSteps] = useState<Milestone[]>()
  const [failed, fail] = useState(false)
  const [attempt, retry] = useState(0)
  const [selected, select] = useState(0)
  const [sortLatest, reverse] = useState(false)
  useEffect(() => {
    dialog.current?.showModal()
  }, [])
  useEffect(() => {
    const controller = new AbortController()
    fail(false)
    fetch('/api/evolution?event=' + encodeURIComponent(report.eventId!) + '&at=' + at, {
      signal:AbortSignal.any([controller.signal,AbortSignal.timeout(10000)])
    }).then(async result => {
      if (!result.ok) throw Error()
      const rows: Evidence[] = await result.json()
      if (!controller.signal.aborted) setSteps(milestones(rows,at))
    }).catch(() => {if (!controller.signal.aborted) fail(true)})
    return () => controller.abort()
  }, [report.eventId,at,attempt])
  const last = steps?.at(-1)
  const total = steps?.reduce((sum,s) => sum+s.reports.length,0) ?? 0
  const minutes = steps && last ? Math.floor((last.through - steps[0].lead.published)/60000) : 0
  const span = minutes >= 1440 ? count(Math.floor(minutes/1440),'day') :
    minutes >= 60 ? count(Math.floor(minutes/60),'hour') : count(minutes,'minute')
  const ordered = sortLatest ? steps?.slice().reverse() : steps
  return <dialog className="evolution" ref={dialog} aria-labelledby="evolution-title"
    onClose={close} onClick={e => {if (e.target === dialog.current) dialog.current.close()}}>
    <div>
      <div className="evo-header">
        <h2 id="evolution-title">Story evolution</h2>
        <Button level="tertiary" onClick={() => dialog.current?.close()}>Close</Button>
      </div>
      <section>
        <div className="evo-label">Through {stamp.format(at)}</div>
        <h3>{report.title}</h3>
        {failed ? <p role="alert">Couldn’t load this event. <Button onClick={() => retry(attempt+1)}>Try again</Button></p>
          : !steps ? <p role="status" className="loading">Loading reports <b/></p>
          : !last ? <p>No matching reports remain for this time. Reopen the story on the live globe.</p>
          : <>
          <div className="evo-stats">
            <span>{count(total,'report')}</span>
            <span>{count(last.publishers,'publisher')}</span>
            <span>{last.countries.length} {last.countries.length === 1 ? 'country' : 'countries'}</span>
          </div>
          <p>{total === 1 ? 'One report so far. Check back as coverage develops.' :
            minutes > 0 ? 'The first and latest reports were published about ' + span + ' apart.' :
            'These reports were published less than a minute apart.'}</p>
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
                {step.lead.title !== report.title && <strong>{step.lead.title}</strong>}
                {steps.length > 1 && step.lead.title === report.title && <strong>{step.lead.source} · Selected headline</strong>}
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
                {frame && <Button onClick={() => {dialog.current?.close(); rewind(step.lead,frame)}}>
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
      </section>
    </div>
  </dialog>
}
