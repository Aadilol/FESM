import { shareId } from './share.ts'
import { useContext, useEffect, useMemo, useState } from 'react'
import { composeEdition, editionName, editionSlot, readingList, type Edition, type Feature } from './edition.ts'
import { countries } from './geography.ts'
import type { NewsReport } from './news.ts'
import { Button, Chip, Link } from './UI.tsx'
import { offline } from './pulse.ts'
import { stamp } from './TimeMachine.tsx'
import { EvolutionButton, EvolutionContext } from './EvolutionPanel.tsx'
import { Media } from './Card.tsx'
import './daily.css'

export type EditionProps = {
  sharedFeature: string | null
  onFeatureHandled: () => void
  live:boolean
  news?: NewsReport[]
  onStoryCount?: (count: number | undefined) => void
  focusReport:(code:string,url:string)=>void
}
type Bundle = { dates:number[]; edition:Edition|null }
const country = (code:string) => countries.find(c=>c.code===code)?.name ?? code
const date = new Intl.DateTimeFormat('en-GB',{weekday:'long',day:'numeric',month:'long',timeZone:'America/Port_of_Spain'})
const issue = (at:number) => date.format(editionSlot(at)) + ' · ' + editionName(at)
const params = new URLSearchParams(location.search)
const initial = params.has('edition') ? Number(params.get('edition')) || -1 : 0
const plural = (n:number, noun:string) => n+' '+(n===1 ? noun : noun==='story' ? 'stories' : noun+'s')

function FeatureStory({item,at,hero,region,open,saved}: {
  item:Feature; saved:boolean; at:number; hero?:boolean; region?:boolean; open?:()=>void
}) {
  const {report:r} = item
  const [failed,fail] = useState('')
  const details = useContext(EvolutionContext)
  const recent = item.earlier > 0 && item.latest > 0
  return <article className={hero?'daily-hero':'daily-story'}>
    <span className="daily-tag">{region ? item.region : hero ? 'Lead story' : r.category === 'World' ? 'World news' : r.category} · {country(r.code)}</span>
    {hero ? <h2><Link href={r.url}>{r.title}&nbsp;↗</Link></h2> :
      <h3><button className="daily-open" aria-haspopup="dialog"
        onClick={event=>details(r,at,{edition:saved ? at : undefined,opener:event.currentTarget})}>
        <span className="sr-only">Story details for </span>{r.title}
      </button></h3>}
    <p className="daily-byline">
      {hero ? r.source : <Link href={r.url}>{r.source}&nbsp;↗</Link>} · {stamp.format(r.published)}
    </p>
    {(hero || item.reports > 1) && <p className="daily-counts">
      {recent && <strong>{plural(item.latest,'report')} in the last 6h</strong>}
      {plural(item.reports,'report')} from {plural(item.publishers,'publisher')}
      {item.countries.length>1 && ' across '+item.countries.length+' countries'}
    </p>}
    {hero && r.image && failed !== r.image && <Media key={r.image} url={r.image} fail={()=>fail(r.image!)}/>}
    {hero && <div className="daily-controls">
      <EvolutionButton edition={saved ? at : undefined} report={r} at={at}/>
      {open && <Button level="tertiary" onClick={open}>On globe →</Button>}
    </div>}
  </article>
}

export function DailyEdition({at,live,sharedFeature,onFeatureHandled,news,focusReport,onStoryCount,onConversations}:EditionProps & {at:number; onConversations: () => void}) {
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
  },[pending,attempt])
  useEffect(()=>{
    if (!archive || !slot) return
    const controller = new AbortController()
    setError(false)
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
  const reading = useMemo(() => edition && readingList(edition, extended), [edition, extended])
  const openStory = useContext(EvolutionContext)
  const [missingFeature, setMissingFeature] = useState(false)
  useEffect(() => {
    if (!sharedFeature || !archive || !edition || edition.at !== initial) return
    const item = readingList(edition, true).items.find(item => shareId(item.report.url) === sharedFeature)
    onFeatureHandled()
    if (!item) {
      setMissingFeature(true)
      return
    }
    if (!reading?.items.includes(item)) extend(true)
    openStory(item.report, edition.at, {edition: edition.at})
  }, [sharedFeature, archive, edition, reading, openStory, onFeatureHandled])
  const storyCount = reading?.items.length
  useEffect(() => {
    onStoryCount?.(storyCount)
    return () => onStoryCount?.(undefined)
  }, [onStoryCount, storyCount])
  const change = (value: number) => {
    if (value === requested) return
    setMissingFeature(false)
    setBundle(undefined)
    choose(value)
    filter('All')
  }
  if (!edition || !reading) return <div className="daily-empty">
    <h1>Daily briefing</h1>
    <Button level="tertiary" onClick={onConversations}>Internet conversations →</Button>
    {!at ? <p role="status">No snapshot for this time. Choose another point or return to live.</p> :
      archive && !bundle && !error ? <p className="loading" role="status">Preparing your briefing <b/></p> :
      requested && archive ? <><p>{error?'Couldn’t load that edition.':'This edition is outside the seven-day archive.'}</p>
        <Button onClick={()=>change(0)}>Latest edition</Button></> :
      <p>No regional reports available in these 24 hours. Try Conversations or another time.</p>}
    {archive && (bundle || error) && <Button level="tertiary" onClick={()=>retry(attempt+1)}>Retry</Button>}
  </div>
  const {lead,regional} = edition
  const {items,updates,finds,extra,minutes} = reading
  const active = regional.some(i=>i.region===region) ? region : 'All'
  const visible = regional.filter(item=>active==='All'||active===item.region)
  const isLatest = archive && !requested
  const canFocus = isLatest && news?.some(r=>r.url===lead.report.url)
  const saved = archive && !!bundle?.edition
  const story = (item:Feature) => <FeatureStory saved={saved} key={item.report.url} item={item} at={edition.at}/>
  return <div className="daily">
    <div className="daily-head">
      <h1>Daily briefing</h1>
      <div className="daily-options">
        {saved ? <details className="edition-options" key={edition.at}>
          <summary aria-label={issue(edition.at) + ', edition options'}><span>{requested ? 'Archive' : 'Latest edition'} · {issue(edition.at)}</span></summary>
          <div className="edition-options-body">
            <label className="sr-only" htmlFor="daily-archive">Browse editions</label>
            <select title={`Published ${stamp.format(edition.at)} · Past 24h · ${plural(items.length, "story")} · About ${minutes} min`} id="daily-archive" value={requested} onChange={event => change(Number(event.target.value))}>
              <option value={0}>Latest edition</option>
              {bundle!.dates.map(time => <option key={time} value={time}>{issue(time)}</option>)}
            </select>
            <p className="sr-only">Published {stamp.format(edition.at)} · Past 24h · {plural(items.length, 'story')} · About {minutes} min</p>
          </div>
        </details> : <span>{live ? 'Current sample' : 'Time Machine · ' + stamp.format(edition.at)}</span>}
        <Button level="tertiary" onClick={onConversations}>Internet conversations →</Button>
      </div>
    </div>
    {missingFeature && <p role="status">The shared story is unavailable. Showing its edition.</p>}
    <div className="daily-front">
      <div className="daily-lead">
        <FeatureStory saved={saved} item={lead} hero at={edition.at} open={canFocus ? ()=>focusReport(lead.report.code,lead.report.url) : undefined}/>
      </div>
      <div className="daily-side">
        {!!updates.length && <><h2>Developing stories</h2>{updates.map(story)}</>}
        {!updates.length && !!finds.length && <><h2>Worth discovering</h2>{finds.map(story)}</>}
      </div>
    </div>
    {archive && (!saved || (isLatest && editionSlot(edition.at)!==slot)) && <p className="daily-alert">
      {error?'Archive unavailable. Showing the current sample.':'Waiting for a new edition from the collector.'}
      <Button level="tertiary" onClick={()=>retry(attempt+1)}>Refresh</Button>
    </p>}
    {!!regional.length && <section>
      <h2>Around the world</h2>
      <div className="daily-controls">{['All',...regional.map(i=>i.region)].map(r=>
        <Chip key={r} aria-pressed={active===r} onClick={()=>filter(r)}>{r}</Chip>)}</div>
      <div className="daily-grid">{visible.map(i=><FeatureStory saved={saved} key={i.report.url} item={i} at={edition.at} region/>)}</div>
    </section>}
    {!!finds.length && !!updates.length && <section><h2>Worth discovering</h2><div className="daily-grid">{finds.map(story)}</div></section>}
    {(extended || readingList(edition,true).items.length > items.length) &&
      <Button onClick={() => extend(!extended)}>{extended ? 'Show fewer stories' : 'Show more stories'}</Button>}
    {!!extra.length && <section><h2>More coverage</h2><div className="daily-grid">{extra.map(story)}</div></section>}
  </div>
}
