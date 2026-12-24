import { useEffect, useState } from 'react'
import { Button, Link, Tab } from './UI.tsx'
import { stamp } from './TimeMachine.tsx'
import { countries } from './geography.ts'
import { publisherName } from './news.ts'
import { elapsed } from './origin.ts'
import type { Evidence } from './evolution.ts'

export const views = ['Overview','Timeline','Spread','Coverage','Perspectives'] as const
export type IntelligenceView = typeof views[number]

export function IntelligenceTabs({view, change, available = views}: {
  view: IntelligenceView
  change: (value: IntelligenceView) => void
  available?: readonly IntelligenceView[]
}) {
  return <div className="story-detail-tabs" role="group" aria-label="Story view">
    {available.map(name => <Tab key={name} aria-pressed={view === name} onClick={() => change(name)}>{name}</Tab>)}
  </div>
}

const place = (code:string) => countries.find(country => country.code === code)?.name ?? code
export function EventSpread({rows, rewind, frameFor}: {
  rows: Evidence[]
  rewind: (point:Evidence, at:number) => void
  frameFor: (point:Evidence) => number | undefined
}) {
  const [index, select] = useState(0)
  const [playing, play] = useState(false)
  const last = rows.length - 1
  useEffect(() => {
    if (!playing) return
    if (index >= last) { play(false); return }
    const timer = setTimeout(() => select(index+1), 1400)
    return () => clearTimeout(timer)
  }, [index, playing, last])
  const jump = (i:number) => { play(false); select(i) }
  const first = rows[0]
  const current = rows[index]
  const frame = frameFor(current)
  const observed = rows.reduce((a,b) => b.observed < a.observed ? b : a)
  const shown = rows.slice(0,index+1)
  const publishers = new Set(shown.map(row => publisherName(row.source))).size
  const locations = new Set(shown.map(row => row.code)).size
  return <div className="event-spread">
    <div className="evo-label">Earliest published report in this sample</div>
    <h3><Link href={first.url}>{first.title} ↗</Link></h3>
    <p>{first.source} · {stamp.format(first.published)} · {place(first.code)}</p>
    <p>FESM first recorded this event on {stamp.format(observed.observed)} via <Link href={observed.url}>{observed.source} ↗</Link>.</p>
    <p>Locations refer to reported events. Publication order alone cannot show who influenced whom.</p>
    {!last ? <p>Only one report so far. No wider spread observed.</p> : <>
      <div className="story-detail-actions">
        <Button level="primary" onClick={() => { if (index === last) select(0); play(!playing) }}>
          {playing ? 'Pause' : 'Play spread'}
        </Button>
        <Button disabled={!index} onClick={() => jump(index-1)}>Previous</Button>
        <Button disabled={index === last} onClick={() => jump(index+1)}>Next</Button>
      </div>
      <input type="range" aria-label="Report in publication order" min={0} max={last} value={index}
        aria-valuetext={current.source + ' · ' + stamp.format(current.published)} onChange={e => jump(+e.target.value)}/>
      <p aria-live="polite">Report {index+1} of {rows.length} · {publishers} {publishers === 1 ? 'publisher' : 'publishers'} · {locations} {locations === 1 ? 'location' : 'locations'}</p>
      <Link href={current.url}>{current.title} ↗</Link>
      <p>{current.source} · {place(current.code)} · {stamp.format(current.published)}</p>
    </>}
    {frame && <Button onClick={() => rewind(current,frame)}>View on historical globe →</Button>}
    {!!last && <ol>{rows.map((row,i) => <li key={row.url} data-active={index===i}>
      <button className="evo-step" aria-pressed={index===i} onClick={() => jump(i)}>
        <span>+{elapsed(row.published-first.published)} · {row.source} · {place(row.code)}</span>
        <strong>{row.title}</strong>
      </button>
    </li>)}</ol>}
  </div>
}
