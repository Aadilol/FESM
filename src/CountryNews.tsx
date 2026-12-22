import { Share } from './Share.tsx'
import { EvolutionButton } from './EvolutionPanel.tsx'
import { CountryBrief } from './CountryBrief.tsx'
import { countryBrief } from './countryBrief.ts'
import { Media } from './Card.tsx'
import { Clock, ageText, useAge } from './pulse.ts'
import { useMemo, useEffect, useState, useRef } from 'react'
import { countries } from './geography.ts'
import { localPerspective, areas, type Area } from './regions.ts'
import {
  headlineIndex,
  splitHeadlines,
  balancedRail,
  sections,
  weights,
  publisherName,
  type EventStory,
} from './news.ts'
import { Chip, Button, Link, Disclosure } from './UI.tsx'

const countryName = (code?: string) => countries.find((c) => c.code === code)?.name ?? code ?? 'Unknown'
export function CountryNews({
  area,changeArea,localSources,chooseCity,
  latest,
  sort,
  inView,
  switchTab,
  pin,
  save,
  rightClosed,hideView,
  folded,
  fold,
  headline,
  openHeadline,
  hours,
  asOf,
  hold,
  city,
  allStories,
  stories,
  visible,
  capacity,
  crossOnly,
  toggleCross,
  highOnly,
  toggleHigh,
  localOnly,
  toggleLocal,
  country,
  choose,
  hover,
  preview,
  section,
  filter,
  mobile,
}: {
  area?:Area
  changeArea:(value?:Area)=>void
  localSources?:number
  chooseCity:(target?:{name:string;point:[number,number]})=>void
  latest: boolean
  sort: (value: boolean) => void
  inView: boolean
  switchTab: (value: boolean) => void
  pin: string
  save: (url: string) => void
  rightClosed:boolean
  hideView:(v:boolean)=>void
  folded: boolean
  fold: (v: boolean) => void
  headline: string
  openHeadline: (id: number, url: string) => void
  crossOnly: boolean
  toggleCross: () => void
  highOnly: boolean
  toggleHigh: () => void
  localOnly: boolean
  toggleLocal: () => void
  visible: number[]
  capacity: number
  hours: number
  asOf: number
  hold: (v: boolean) => void
  city?: string
  allStories: Map<number, EventStory[]>
  stories: Map<number, EventStory[]>
  country: number
  choose: (id: number) => void
  hover: number
  preview: (id: number) => void
  section: string
  filter: (s: string) => void
  mobile: boolean
}) {
  const parent = area?.parent || area?.name || ''
  const [limit, more] = useState(30)
  const sharedCountry = new URLSearchParams(location.search)
  const [chosen, jump] = useState(headline)
  const index = useMemo(() => headlineIndex(allStories, latest), [allStories, latest])
  const [expanded, expand] = useState('')
  const selection = country + section
  const [preferLocal,prefer] = useState(false)
  const national = useMemo(()=>{
    const list = stories.get(country)
    return list && preferLocal ? localPerspective(list,countries[country].code) : list
  },[stories,country,preferLocal])
  const cities = new Map<string,[number,number]>()
  for (const item of national ?? []) for(const r of item.reports)
    if (r.cityPoint && r.confidence!=='Limited') cities.set(r.place,r.cityPoint)
  const [scope, setScope] = useState('')
  const header = useRef<HTMLDivElement>(null)
  function selectScope(value: string) {
    jump('')
    setScope(value)
    expand('')
    requestAnimationFrame(() => header.current?.scrollIntoView({ block: 'nearest' }))
  }
  const summary = national?.length && !city ? countryBrief(national) : undefined
  const filtered =
    summary && scope
      ? scope === 'Emerging'
        ? summary.emerging
        : scope === 'Cross-border'
          ? summary.shared
          : national?.filter((e) => e.lead.category === scope)
      : undefined
  const briefing =
    summary && national ? (
      <CountryBrief
        summary={summary}
        key={section}
        events={national}
        hours={hours}
        scope={filtered?.length ? scope : ''}
        select={selectScope}
        filters={[
          section === 'All news' ? '' : section,
          localOnly ? 'local publishers' : '',
          highOnly ? 'high confidence' : '',
          crossOnly ? 'cross-border' : '',
        ].filter(Boolean)}
      />
    ) : null
  const selected = national?.find((s) => s.reports.some((r) => r.url === chosen))
  const rows = city
    ? national?.flatMap(s=>{
      const lead = s.reports.find(r=>r.cityPoint && r.confidence!=='Limited' && r.place===city)
      return lead ? [{...s,lead}] : []
    })
    : selected
      ? [selected, ...national!.filter((s) => s !== selected)]
      : filtered?.length
        ? filtered
        : national
  const [open, show] = useState('')

  const trigger = useRef<HTMLButtonElement | null>(null)
  const find = (url: string) =>
    url ? [...allStories.values()].flat().find((s) => s.lead.url === url) : undefined
  const pinned = find(pin),
    reading = find(open)
  const rail = balancedRail(visible, stories, capacity + 6)
  const choices = rail.map((id) => stories.get(id)![0])
  if (pinned) choices.unshift(pinned)
  const { cards, headlines } = splitHeadlines(index, rightClosed?[]:reading ? [reading, ...choices] : choices, capacity)
  const localTab = mobile && inView && !rows
  const empty = <p className="view-empty">No matches in view. Rotate the globe or choose World.</p>
  useEffect(() => {
    if (!open) return
    hold(true)
    return () => hold(false)
  }, [open, hold])
  function close() {
    show('')
    preview(-1)
    requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }))
  }
  useEffect(() => {
    if (!reading) return
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.querySelector('.settings,.search,details[open],dialog[open]')) {
        e.stopPropagation()
        close()
      }
    }
    window.addEventListener('keydown', escape, true)
    return () => window.removeEventListener('keydown', escape, true)
  }, [reading])
  useEffect(() => {
    if (open && !reading) {
      show('')
      preview(-1)
    }
  }, [open, reading])
  const deck =
    !rows && (reading || cards.length > 0) ? (
      <Clock.Provider value={asOf}>
        <aside className={'press-deck' + (reading ? ' reading' : '')} aria-label="Stories in view">
          {reading ? (
            <>
              <div className="press-tools">
                <button autoFocus onClick={close}>
                  Close
                </button>
                <button aria-pressed={pin === open} onClick={() => save(pin === open ? '' : open)}>
                  {pin === open ? 'Unpin' : 'Pin story'}
                </button>
              </div>
              <strong className="press-place">{countryName(reading.lead.code)}</strong>

              <Report story={reading} main />
              <Button onClick={() => choose(countries.findIndex((c) => c.code === reading.lead.code))}>
                Explore country →
              </Button>
            </>
          ) : (
            cards.slice(0, capacity).map((story, i) => {
              const id = countries.findIndex((c) => c.code === story.lead.code)
              return (
                <PressCard
                  key={story.lead.url}
                  story={story}
                  featured={i === 0}
                  pinned={story === pinned}
                  lit={id === hover}
                  preview={(value) => preview(value ? id : -1)}
                  open={(el) => {
                    trigger.current = el
                    show(story.lead.url)
                    preview(id)
                  }}
                />
              )
            })
          )}
        </aside>
      </Clock.Provider>
    ) : null
  return (
    <>
      {folded ? (
        <button
          className="restore-global"
          onClick={() => fold(false)}
          aria-label="Expand Global Headlines"
        >
          +<span>Global headlines</span>
        </button>
      ) : (
        <section
          key={country + section}
          className="geo-index news-panel"
          aria-label={rows ? 'Country news' : localTab ? 'In view' : 'Global headlines'}
        >
          {rows ? (
            <Button level="tertiary" onClick={() => choose(city ? country : -1)}>
              {city ? 'Country overview' : 'All countries'}
            </Button>
          ) : null}
          {rows ? (
            <h2>{city ?? countries[country].name}</h2>
          ) : (
            <>
              {mobile ? (
                <div className="head-tabs">
                  <Chip
                    aria-pressed={!inView}
                    onClick={() => {
                      switchTab(false)
                      show('')
                      preview(-1)
                    }}
                  >
                    Global
                  </Chip>
                  <Chip aria-pressed={inView} onClick={() => switchTab(true)}>
                    In view
                  </Chip>
                </div>
              ) : (
                <PanelTitle global collapse={()=>{preview(-1);fold(true)}}/>
              )}
              {!localTab && (
                <div className="head-tabs">
                  <Chip aria-pressed={!latest} onClick={() => sort(false)}>
                    Top
                  </Chip>
                  <Chip aria-pressed={latest} onClick={() => sort(true)}>
                    Latest
                  </Chip>
                </div>
              )}
              <details className="head-filters" data-region={!!area}>
                <summary>
                  Filters{area && ' · ' + area.name}{section !== 'All news' ? ' · ' + section : ''}
                  {localOnly || highOnly || crossOnly ? ' · Active' : ''}
                </summary>
                <select
                  aria-label="Region" value={parent}
                  onChange={e=>changeArea(areas.find(a=>a.name===e.target.value))}
                >
                  <option value="">All regions</option>
                  {areas.filter(a=>!a.parent).map(a=><option key={a.name}>{a.name}</option>)}
                </select>
                {parent && <select aria-label="Subregion" value={area?.name}
                  onChange={e=>changeArea(areas.find(a=>a.name===e.target.value))}>
                  <option value={parent}>All subregions</option>
                  {areas.filter(a=>a.parent===parent).map(a=><option key={a.name}>{a.name}</option>)}
                </select>}
                <select
                  aria-label="Filter global and visible news"
                  value={section}
                  onChange={(e) => filter(e.target.value)}
                >
                  {sections.map((s) => (
                    <option key={s} value={s}>
                      {s === 'World' ? 'Conflict & safety' : s}
                    </option>
                  ))}
                </select>
                <button className="local-editions" aria-pressed={localOnly} onClick={toggleLocal}>
                  Local publishers only
                </button>
                <button className="local-editions" aria-pressed={highOnly} onClick={toggleHigh}>
                  High confidence only
                </button>
                <button className="local-editions" aria-pressed={crossOnly} onClick={toggleCross}>
                  Cross-border only
                </button>
              </details>
            </>
          )}
          {rows && (
            <select
              aria-label="Filter country news"
              value={section}
              onChange={(e) => {
                jump('')
                setScope('')
                filter(e.target.value)
              }}
            >
              {sections.map((s) => (
                <option value={s} key={s}>
                  {s === 'World'
                    ? 'Conflict & safety'
                    : s === 'Science'
                      ? 'Science & inventions'
                      : s === 'Health'
                        ? 'Health & outbreaks'
                        : s}
                </option>
              ))}
            </select>
          )}
          {rows && <div className="country-lens">
            {!!cities.size && <select aria-label="Explore city" value={city ?? ''} onChange={e=>{
              const name=e.target.value, point=cities.get(name)
              jump('')
              setScope('')
              chooseCity(point ? {name,point} : undefined)
            }}>
              <option value="">All locations · {cities.size} {cities.size===1?'city':'cities'}</option>
              {[...cities.keys()].sort().map(name=><option key={name}>{name}</option>)}
            </select>}
            <Chip aria-pressed={preferLocal} onClick={()=>{jump('');prefer(!preferLocal)}}>Local perspective</Chip>
            {localSources!==undefined && localSources<2 && <p>Coverage gap · {localSources===0?'No local publishers monitored':'One local publisher monitored'}.</p>}
            {preferLocal && <p>{rows.some(s=>s.lead.publisherCountry===countries[country].code)
              ? 'Publishers based here appear first.'
              : 'No matching local reports. Showing all available coverage.'}</p>}
          </div>}
          {localTab && (deck ?? empty)}
          {mobile && briefing && <details open={sharedCountry.get('country') === countries[country]?.code && !sharedCountry.has('story')}><summary>Country briefing</summary>{briefing}</details>}
          {rows ? (
            <>
              <div ref={header} className="country-selection">
                {selected && (
                  <Button level="tertiary" onClick={() => jump('')}>
                    Restore ranked order
                  </Button>
                )}
                {!!filtered?.length && (
                  <Button level="tertiary" onClick={() => selectScope('')}>
                    Clear {scope === 'World' ? 'safety' : scope} filter
                  </Button>
                )}
                <p>
                  {rows.length} {rows.length === 1 ? 'event' : 'events'} ·{' '}
                  {rows.reduce((n, s) => n + s.reports.length, 0)}{' '}
                  {rows.length === 1 && rows[0].reports.length === 1 ? 'report' : 'reports'}
                </p>
              </div>
              {!rows.length && <p>No city reports in this window. Try the country overview.</p>}
              {rows.slice(0, expanded === selection ? undefined : 5).map((story, i) => (
                <Report
                  key={story.lead.url}
                  story={
                    story === selected
                      ? { ...story, lead: story.reports.find((r) => r.url === chosen) ?? story.lead }
                      : story
                  }
                  main={i === 0}
                />
              ))}
              {rows.length > 5 && (
                <Button level="tertiary" onClick={() => expand(expanded === selection ? '' : selection)}>
                  {expanded === selection ? 'Show top five' : 'Show all ' + rows.length + ' events'}
                </Button>
              )}
            </>
          ) : localTab ? null : (
            <>
              {!headlines.length && (
                <p>
                  {allStories.size
                    ? 'All matches are on the visible story cards.'
                    : 'No matching stories. Clear filters or try 7D.'}
                </p>
              )}
              {headlines.slice(0, limit).map(({ id, report }, i) => (
                <button
                  key={report.url}
                  title={report.source + ' · ' + report.category}
                  className={'news-country global-row' + (hover === id ? ' over' : '')}
                  onMouseEnter={() => preview(id)}
                  onMouseLeave={() => preview(-1)}
                  onFocus={() => preview(id)}
                  onBlur={() => preview(-1)}
                  onClick={() => openHeadline(id, report.url)}
                >
                  <small>
                    {String(i + 1).padStart(2, '0')} · {countries[id].name} ·{' '}
                    {ageText(report.published, asOf)}
                  </small>
                  <strong>{report.title}</strong>
                </button>
              ))}
              {limit < headlines.length && (
                <Button level="tertiary" onClick={() => more(limit + 30)}>
                  More headlines
                </Button>
              )}
              <Disclosure title="How stories rank">
                <p>
                  Top ranks events by significance. Latest uses the newest report per event.
                  Events on the visible cards are excluded here.
                </p>
                <p>
                  Cross-border links compare event locations within 48 hours using shared headline
                  details, storm names or reported effects. Links are inferred from the selected reports.
                  Publisher locations alone cannot create a link.
                </p>
                <p>
                  The strongest visible story leads. Other globe cards favour different publishers and
                  categories within ten points of the next highest score. Country lists keep their
                  significance order. Open a story’s score to see the six factors. Scores reflect the
                  filtered feeds and time window. They measure editorial priority, not accuracy or
                  audience size.
                </p>
                <p>
                  We count each publisher once and discount identical headlines. Syndication may still
                  inflate coverage. Impact uses headline keywords and WHO bulletins. Reach counts known
                  publisher countries. Scores decline further after 24 hours without a new publisher.
                </p>
                <p>
                  High confidence requires a location cue in the headline or an explicit event venue in
                  the summary. Confidence describes the location match only. Other affected countries
                  require a reported consequence. Local means the publisher serves the country where the
                  event was reported. English editions come directly from publishers. Places come from
                  headlines and summaries. A match can be uncertain. Sports require a location cue, and
                  ambiguous reports are left off the map.
                </p>
                <p>
                  City names adapted from <Link href="https://www.geonames.org/">GeoNames ↗</Link> under{' '}
                  <Link href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0 ↗</Link>.
                </p>
              </Disclosure>
            </>
          )}
        </section>
      )}
      {!mobile && briefing && <aside className="geo-index country-dossier">{briefing}</aside>}
      {!mobile && !rows && (
        <>
          {rightClosed?<button className="restore-global restore-view" aria-label="Expand In View" onClick={()=>hideView(false)}>+<span>In view</span></button>:<>
          <div className="in-view-title"><PanelTitle collapse={()=>{show('');preview(-1);hideView(true)}}/></div>
          {deck ?? empty}</>}
        </>
      )}
    </>
  )
}
function PanelTitle({global=false,collapse}:{global?:boolean;collapse:()=>void}) {
  return <div className="head-title">
    <h2>{global ? 'Global headlines' : 'In view'}</h2>
    <button aria-label={global ? 'Collapse Global Headlines' : 'Collapse In View'} onClick={collapse}>−</button>
  </div>
}
function Picture({ story }: { story: EventStory }) {
  const [failed, fail] = useState<string[]>([])
  const image = [story.lead, ...story.reports].find((r) => r.image && !failed.includes(r.image))?.image
  return image ? <Media key={image} url={image} fail={() => fail((prev) => [...prev, image])} /> : null
}
function PressCard({
  story,
  featured,
  pinned,
  lit,
  preview,
  open,
}: {
  story: EventStory
  featured: boolean
  pinned: boolean
  lit: boolean
  preview: (v: boolean) => void
  open: (el: HTMLButtonElement) => void
}) {
  const age = useAge()
  const { lead, publishers } = story
  return (
    <button
      className={'press-card' + (featured ? ' feature' : '') + (lit ? ' lit' : '')}
      title={lead.title}
      onMouseEnter={() => preview(true)}
      onMouseLeave={() => preview(false)}
      onFocus={() => preview(true)}
      onBlur={() => preview(false)}
      onClick={(e) => open(e.currentTarget)}
    >
      <Picture story={story} />
      <span className="press-copy">
        <small>
          {pinned ? 'Pinned · ' : ''}
          {countryName(lead.code)} ·{' '}
          {story.shared ? 'Cross-border' : lead.category === 'World' ? 'Safety' : lead.category} ·{' '}
          {age(lead.published)}
        </small>
        <strong>{lead.title}</strong>
        <small>
          {publisherName(lead.source)}
          {publishers > 1 ? ' + ' + (publishers - 1) + ' more' : ''}
        </small>
      </span>
    </button>
  )
}
function Report({ story, main }: { story: EventStory; main: boolean }) {
  const { lead, reports, publishers } = story
  const anchor =
    reports.find((p) => p.confidence === 'High') ??
    reports.find((p) => p.confidence === 'Medium') ??
    lead
  const impacts = new Map(
    reports.flatMap((p) => (p.affected ?? []).map((a) => [a.code, { ...a, report: p }] as const)),
  )
  const outlets = new Map(reports.map((p) => [publisherName(p.source), countryName(p.publisherCountry)]))
  return (
    <article className={main ? 'headline' : ''}>
      {main && <Picture story={story} />}
      <small>
        {lead.category === 'World' ? 'Conflict & safety' : lead.category} ·{' '}
        {new Date(lead.published).toLocaleString(undefined, {
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })}
      </small>
      <h3>{lead.title}</h3>
      <Link href={lead.url}>
        {lead.source}
        {lead.local ? ' · Local' : ''} ↗
      </Link>
      <Share title={lead.title} story={lead.url} country={lead.code} />
      <EvolutionButton report={lead}/>
      {story.shared && (
        <Disclosure title={'Cross-border · ' + story.shared.codes.length + ' countries'}>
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
      <Disclosure title={'Significance · ' + story.score + '/100'}>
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
    </article>
  )
}
