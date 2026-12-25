import { countries } from './geography.ts'
import { areas } from './regions.ts'
import { categoryLabel, countryLabel } from './search.ts'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Communities } from './Communities.tsx'
import { Tab, Popover } from './UI.tsx'
import { tree } from './treemap.ts'
import { growthTone, newsTiles, topicTiles, type Tile } from './topicTiles.ts'
import { aroundTheWeb, type Snapshot, type Conversation } from './topics.ts'
import type { NewsReport } from './news.ts'
import { stamp } from './TimeMachine.tsx'
import './topicExplorer.css'

const lenses = ['Topics', 'Countries', 'Categories', 'Compare'] as const
export type Lens = typeof lenses[number]
type Props = {
  lens: Lens
  change: (lens: Lens) => void
  data: Snapshot
  reports?: NewsReport[]
  hours: number
  cell: number
  dark: boolean
  trace: (group: Conversation) => void
  onSampleCount?: (count: number) => void
  explore: (id: number) => void
  geographic: (id: number, category: string) => void
}

export function TopicExplorer(props: Props) {
  const { lens, change, data, trace } = props
  return (
    <section id="view-content" tabIndex={-1} className="topic-explorer" aria-label="Topics">
      <div className="lens-bar" role="group" aria-label="Topics view">
        {lenses.map(name => <Tab key={name} aria-pressed={lens === name} onClick={() => change(name)}>{name}</Tab>)}
      </div>
      {lens === 'Compare' ? (
        <div className="compare-scroll">
          <h1>Compare communities</h1>
          <p>{data.asOf ? 'Posts by topic · Past 24h ending ' + stamp.format(data.asOf) : 'No snapshot for this time'}
            <Popover>Each group uses its own unique sampled posts. Both communities need at least 10 posts for percentages. Samples of 10 to 29 posts are labeled limited. The time range controls rewind depth.</Popover>
          </p>
          <Communities data={data} trace={trace} onSampleCount={props.onSampleCount} />
        </div>
      ) : <Mosaic key={lens} {...props} />}
    </section>
  )
}

function Mosaic({lens, data, reports, hours, cell, dark, explore, geographic}: Props) {
  const viewport = useRef<HTMLDivElement>(null)
  const [size, resize] = useState([0, 0])
  const [hover, preview] = useState('')
  const [previewLeft, setPreviewLeft] = useState(false)
  const [list, setList] = useState(false)
  const [query, setQuery] = useState('')
  const [region, setRegion] = useState('')
  const items = useMemo(() => lens === 'Topics'
    ? topicTiles(data.clusters, data.asOf, hours)
    : newsTiles(reports ?? [], data.asOf, hours, lens === 'Countries'),
    [data.clusters, data.asOf, hours, reports, lens])
  useLayoutEffect(() => {
    const node = viewport.current!
    const observer = new ResizeObserver(() => resize([node.clientWidth, node.clientHeight]))
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  const area = areas.find(item => item.name === region)
  const needle = query.trim().toLocaleLowerCase()
  const matching = useMemo(() => items.filter(tile => {
    if (lens !== 'Countries') return true
    const place = countries[tile.id]
    const label = countryLabel(place.code, place.name)
    return (!area || area.codes.includes(place.code)) &&
      (!needle || [label, place.name, place.code].some(value => value.toLocaleLowerCase().includes(needle)))
  }), [items, lens, area, needle])
  const fallback = lens === 'Topics' ? matching.find(item => item.id === aroundTheWeb) : undefined
  const tiles = useMemo(() => matching.filter(item => item !== fallback), [matching, fallback])
  const min = Math.ceil(100 / cell)
  const cols = Math.max(min, Math.floor(size[0] / cell))
  const rows = Math.max(Math.floor(size[1] / cell), min * Math.ceil(tiles.length / Math.floor(cols / min)))
  const blocks = useMemo(() => list ? [] : tree(tiles, 0, 0, cols, rows, min), [tiles, cols, rows, min, list])
  const unit = lens === 'Topics' ? 'post' : 'report'
  const range = hours === 168 ? '7d' : hours + 'h'
  const span = Math.min(24, hours) + 'h'
  const count = matching.reduce((sum, tile) => sum + tile.count, 0)
  const largest = Math.max(1, ...tiles.map(tile => tile.count))
  const name = (tile: Tile) => lens === 'Categories' ? categoryLabel(tile.name) :
    lens === 'Countries' ? countryLabel(countries[tile.id].code, tile.name) : tile.name
  const label = (tile: Tile) => tile.count.toLocaleString() + ' ' + unit + (tile.count === 1 ? '' : 's')
  const difference = (tile: Tile) => tile.prior === undefined ? 'No earlier comparison' :
    tile.recent + ' vs ' + tile.prior + ' in the previous ' + span
  const status = (tile: Tile) => tile.prior === undefined ? 'No baseline' : growthLabels[growthTone(tile) - 1]
  const active = matching.find(item => item.name === hover)
  function open(tile: Tile) {
    if (lens === 'Topics') explore(tile.id)
    else geographic(tile.id, lens === 'Categories' ? tile.name : 'All news')
  }

  return <>
    <div className="mosaic-title">
      <h1 className="sr-only">{lens}</h1>
      <div className="mosaic-tools">
        <span><strong>{matching.length} {matching.length !== 1 ? lens.toLowerCase() : lens === 'Topics' ? 'topic' : lens === 'Countries' ? 'country' : 'category'}</strong> · {count.toLocaleString()} {unit}{count === 1 ? '' : 's'} · {range}</span>
        <div role="group" aria-label="Display">
          <Tab aria-pressed={!list} onClick={() => setList(false)}>Treemap</Tab>
          <Tab aria-pressed={list} onClick={() => setList(true)}>List</Tab>
        </div>
      </div>
      <div className="growth-key" aria-label={'Growth compared with the previous ' + span}>
        {growthLabels.map((label, index) => <span key={label}>
          <b style={{background:'var(--blue-' + (index + 1) + ')'}} aria-hidden="true"/>{label}
        </span>)}
        {tiles.some(tile => tile.prior === undefined) && <span><b/>No baseline</span>}
        <small>{!list && 'Size by volume · '}Last {span} vs previous {span}</small>
      </div>
      {lens === 'Countries' && <div className="country-lookup">
        <input type="search" aria-label="Find a country" placeholder="Find a country"
          value={query} onChange={event => { setQuery(event.target.value); preview('') }}/>
        <select aria-label="Filter by region" value={region} onChange={event => { setRegion(event.target.value); preview('') }}>
          <option value="">All regions</option>
          {areas.filter(item => !item.parent).map(item => <option key={item.name}>{item.name}</option>)}
        </select>
      </div>}
    </div>
    <div className="tree mosaic-scroll" ref={viewport}>
      {!matching.length ? <p role="status">{items.length ? 'No countries match. Try another name or region.' :
        'No ' + unit + 's in this window. Try a longer range or return to live coverage.'}</p> :
        list ? <ol className="mosaic-list" aria-label={lens + ' by volume'}>
          {tiles.map(tile => <li key={tile.name}>
            <button onClick={() => open(tile)} title={difference(tile)}>
              <strong>{name(tile)}</strong>
              <i aria-hidden="true" style={{width:100*tile.count/largest+'%'}}/>
              <span><b aria-hidden="true" style={{background:tile.prior === undefined ? 'var(--paper)' : 'var(--blue-'+growthTone(tile)+')'}}/>{status(tile)}</span><span>{label(tile)}</span>
            </button>
          </li>)}
        </ol> : <div className="tiles" style={{ height: rows * cell, position: 'relative' }}>
          {blocks.map(({item, x, y, w, h}) => {
            const tone = growthTone(item)
            const wide = w * cell >= 168 && h * cell >= 120
            const large = w * cell >= 232 && h * cell >= 192
            function showPreview(node: HTMLElement) {
              const rect = node.getBoundingClientRect()
              setPreviewLeft(rect.left + rect.width / 2 > window.innerWidth / 2)
              preview(item.name)
            }
            return <button key={item.name} title={name(item) + ' · ' + label(item)}
              aria-description={[status(item), difference(item), 'Open on globe'].join('. ')}
              style={{left:x*cell, top:y*cell, width:(w-1)*cell, height:(h-1)*cell,
                background:item.prior === undefined ? 'var(--paper)' : 'var(--blue-' + tone + ')',
                border:item.prior === undefined ? 'var(--rule)' : undefined,
                color:item.prior === undefined ? 'var(--ink)' : (dark ? tone === 4 : tone === 1) ? 'var(--on-deep)' : 'var(--on-pale)'}}
              onFocus={e => showPreview(e.currentTarget)} onBlur={() => preview('')}
              onMouseEnter={e => showPreview(e.currentTarget)} onMouseLeave={() => preview('')}
              onClick={() => open(item)}>
              <strong style={{fontSize:large ? '28px' : wide ? 'var(--headline)' : 'var(--tile-size,var(--compact))'}}>{name(item)}</strong>
              <span>{wide ? label(item) : item.count.toLocaleString()}</span>
              {!wide && <span className="sr-only">{unit}{item.count === 1 ? '' : 's'}</span>}
              {tone === 1 && <i aria-hidden>▲</i>}
            </button>
          })}
        </div>}
    </div>
    {fallback && <button className="mosaic-fallback" onClick={() => open(fallback)}>
      <strong>{fallback.name}</strong><span>{label(fallback)} · Unclassified</span>
    </button>}
    {active && !list && <aside className="tile-preview" style={previewLeft ? {left:'var(--three)',right:'auto'} : undefined}>
      <b>{name(active)} · {label(active)}</b>
      <div>{difference(active)}</div>
      {active.story && <><small>{active.story.source}</small><strong>{active.story.title}</strong></>}
    </aside>}
  </>
}

const growthLabels = ['Fast rise', 'Rising', 'Steady', 'Falling'] as const
