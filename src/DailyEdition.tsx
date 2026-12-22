import { useEffect, useMemo, useState } from 'react'
import { composeEdition, editionName, editionSlot, readingList, type Edition, type Feature } from './edition.ts'
import { countries } from './geography.ts'
import type { NewsReport } from './news.ts'
import type { useVisit } from './Visit.tsx'
import { Button, Chip, Link, Popover } from './UI.tsx'
import { Share } from './Share.tsx'
import { offline } from './pulse.ts'
import { stamp } from './TimeMachine.tsx'
import { EvolutionButton } from './EvolutionPanel.tsx'
import { Media } from './Card.tsx'
import './daily.css'

export type EditionProps = {
  live:boolean
  news?: NewsReport[]
  visit: ReturnType<typeof useVisit>
  focusReport:(code:string,url:string)=>void
}
type Bundle = { dates:number[]; edition:Edition|null }
const country = (code:string) => countries.find(c=>c.code===code)?.name ?? code
const date = new Intl.DateTimeFormat('en-GB',{weekday:'long',day:'numeric',month:'long',timeZone:'America/Port_of_Spain'})
const issue = (at:number) => date.format(editionSlot(at)) + ' · ' + editionName(at)
const params = new URLSearchParams(location.search)
const initial = params.has('edition') ? Number(params.get('edition')) || -1 : 0
const plural = (n:number, noun:string) => n+' '+(n===1 ? noun : noun==='story' ? 'stories' : noun+'s')

function FeatureStory({item,at,hero,region,open}: {
  item:Feature; at:number; hero?:boolean; region?:boolean; open?:()=>void
}) {
  const {report:r} = item
  const [failed,fail] = useState('')
  return <article className={hero?'daily-hero':'daily-story'}>
    <Link href={r.url}>
      {hero && r.image && failed !== r.image && <Media key={r.image} url={r.image} fail={()=>fail(r.image!)}/>}
      <span className="daily-tag">{region ? item.region : hero ? 'The big story' : r.category === 'World' ? 'World news' : r.category} · {country(r.code)}</span>
      <h3>{r.title}&nbsp;↗</h3>
    </Link>
    <p>{r.source} · {stamp.format(r.published)}</p>
    {(hero || item.reports > 1) && <p>
      {plural(item.reports,'report')} from {plural(item.publishers,'publisher')}
      {item.countries.length>1 && ' across '+item.countries.length+' countries'}
      {item.earlier > 0 && item.latest > 0 && ' · '+item.latest+' in the last 6h'}
    </p>}
    <div className="daily-controls">
      <EvolutionButton report={r} at={at}/>
      {open && <Button level="tertiary" onClick={open}>On globe →</Button>}
    </div>
  </article>
}

export function DailyEdition({at,live,news,visit,focusReport}:EditionProps & {at:number}) {
  const [requested, choose] = useState(initial)
  const [extended, extend] = useState(params.get('length')==='extended')
  const [bundle, setBundle] = useState<Bundle>()
  const [error, setError] = useState(false)
  const [attempt, retry] = useState(0)
  const [region, filter] = useState('All')
  const archive = live && !offline
  const slot = at && editionSlot(at)
  const ready = !!news?.length
  const pending = archive && !!bundle && !requested && (!bundle.edition || editionSlot(bundle.edition.at)!==slot)
  useEffect(()=>{
    if (!pending) return
    const timer = window.setTimeout(()=>retry(n=>n+1),60000)
    return ()=>clearTimeout(timer)
  },[pending])
  useEffect(()=>{
    if (!archive || !slot) return
    const controller = new AbortController()
    setError(false)
    setBundle(undefined)
    fetch('/api/editions'+(requested ? '?at='+requested : ''),{
      signal:AbortSignal.any([controller.signal,AbortSignal.timeout(10000)])
    }).then(async response=>{
      if (!response.ok) throw Error()
      const result:Bundle = await response.json()
      if (!controller.signal.aborted) setBundle(result)
    }).catch(()=>{ if (!controller.signal.aborted) setError(true) })
    return ()=>controller.abort()
  },[archive,requested,slot,attempt,ready])
  const fallback = useMemo(()=> !archive || (!requested && (error || (bundle && !bundle.edition)))
    ? composeEdition(news ?? [],at) : undefined,[news,at,archive,error,requested,bundle])
  const edition = archive ? bundle?.edition ?? fallback : fallback
  const change = (value:number) => { choose(value); filter('All') }
  if (!edition) return <div className="daily-empty">
    <h1>Daily briefing</h1>
    {archive && !bundle && !error ? <p className="loading" role="status">Preparing your briefing <b/></p> :
      requested && archive ? <><p>{error?'Couldn’t load that edition.':'This edition is outside the seven-day archive.'}</p>
        <Button onClick={()=>change(0)}>Latest edition</Button></> :
      <p>No regional reports available in these 24 hours. Try Conversations or another time.</p>}
    {archive && (bundle || error) && <Button level="tertiary" onClick={()=>retry(attempt+1)}>Retry</Button>}
  </div>
  const {lead,regional} = edition
  const {items,updates,finds,extra,minutes} = readingList(edition,extended)
  const active = regional.some(i=>i.region===region) ? region : 'All'
  const visible = regional.filter(item=>active==='All'||active===item.region)
  const isLatest = archive && !requested
  const covered = new Set(items.flatMap(i=>[i.report.url,i.report.eventId].filter(Boolean)))
  const missed = isLatest ? visit.items.filter(i=>!covered.has(i.id)&&!covered.has(i.lead.url)).slice(0,extended?5:3) : []
  const canFocus = isLatest && news?.some(r=>r.url===lead.report.url)
  const saved = archive && !!bundle?.edition
  const story = (item:Feature) => <FeatureStory key={item.report.url} item={item} at={edition.at}/>
  return <div className="daily">
    <div className="daily-head">
      <div>
        <div className="daily-tag">{saved ? issue(edition.at) : live ? 'Current sample' : 'Time Machine'}</div>
        <h1>Daily briefing</h1>
        <div>{stamp.format(edition.at)} · Past 24h · {plural(items.length,'story')} · <span className="daily-length">About {minutes} min</span>
          <Popover>Morning and evening editions are saved at the first collection after 6 a.m. and 6 p.m. Trinidad and Tobago time. Report times use your local clock. We rank coverage by significance, reserve regional picks and allow 30 seconds per story. Reading time excludes linked articles and personal updates.</Popover>
        </div>
      </div>
      <div className="daily-options">
        {saved && <select aria-label="Edition archive" value={requested} onChange={e=>change(Number(e.target.value))}>
          <option value={0}>Latest edition</option>
          {bundle!.dates.map(t=><option key={t} value={t}>{issue(t)}</option>)}
        </select>}
        <div className="daily-controls">
          <Chip aria-pressed={!extended} onClick={()=>extend(false)}>Quick read</Chip>
          <Chip aria-pressed={extended} onClick={()=>extend(true)}>Extended</Chip>
          {saved && <Share title={'FESM · '+issue(edition.at)} edition={edition.at} extended={extended}/>}
        </div>
      </div>
    </div>
    {archive && (!saved || (isLatest && editionSlot(edition.at)!==slot)) && <p className="daily-alert">
      {error?'Archive unavailable. Showing the current sample.':'Waiting for a new edition from the collector.'}
      <Button level="tertiary" onClick={()=>retry(attempt+1)}>Refresh</Button>
    </p>}
    <div className="daily-front">
      <FeatureStory item={lead} hero at={edition.at} open={canFocus ? ()=>focusReport(lead.report.code,lead.report.url) : undefined}/>
      <div className="daily-side">
        {!!updates.length && <><h2>Developing stories</h2>{updates.map(story)}</>}
        {!!missed.length && <><h2>What you missed</h2><p>Since your visit · Live, only on this device</p>
          {missed.map(i=><button key={i.id} className="daily-missed" onClick={()=>focusReport(i.lead.code,i.lead.url)}>
            <span className="daily-tag">{i.status} · {country(i.lead.code)}</span>{i.lead.title}&nbsp;→
          </button>)}</>}
        {!updates.length && !missed.length && !!finds.length && <><h2>Worth discovering</h2>{finds.map(story)}</>}
      </div>
    </div>
    {!!regional.length && <section>
      <h2>Around the world</h2>
      <div className="daily-controls">{['All',...regional.map(i=>i.region)].map(r=>
        <Chip key={r} aria-pressed={active===r} onClick={()=>filter(r)}>{r}</Chip>)}</div>
      <div className="daily-grid">{visible.map(i=><FeatureStory key={i.report.url} item={i} at={edition.at} region/>)}</div>
    </section>}
    {!!finds.length && (!!updates.length || !!missed.length) && <section><h2>Worth discovering</h2><div className="daily-grid">{finds.map(story)}</div></section>}
    {!!extra.length && <section><h2>More coverage</h2><div className="daily-grid">{extra.map(story)}</div></section>}
  </div>
}
