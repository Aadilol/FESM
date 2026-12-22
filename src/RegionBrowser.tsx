import { useRef, useState } from 'react'
import { countries } from './geography.ts'
import { areas, type Area } from './regions.ts'
import { Button, Chip } from './UI.tsx'
import './regions.css'

export type MapTools = {
  area?: Area
  changeArea:(area?:Area,id?:number)=>void
  projectFlat:(flat:boolean)=>void
  publishers?:Map<string,Set<string>>
  counts:ReadonlyMap<number,readonly unknown[]>
}

export function RegionBrowser({tools,news}: {tools:MapTools;news:boolean}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [area,select] = useState(tools.area)
  const [gaps,limit] = useState(false)
  const [search,find] = useState('')
  const [open,show] = useState(false)
  const parent = area?.parent || area?.name
  const list = open ? countries.map((c,id)=>({c,id,pubs:[...tools.publishers?.get(c.code) ?? []],
    total:tools.counts.get(id)?.length ?? 0}))
    .filter(({c,id,pubs})=>id && c.code!=='-99' && (!area || area.codes.includes(c.code)) &&
      (!gaps || pubs.length<2) && c.name.toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a,b)=>b.total-a.total || a.c.name.localeCompare(b.c.name)) : []
  function apply(id?:number) {
    dialog.current?.close()
    tools.changeArea(area,id)
  }
  return <>
    <button className="region-trigger" aria-haspopup="dialog" title={tools.area?.name ?? 'Regions and coverage gaps'}
      onClick={()=>{select(tools.area); find(''); limit(false); show(true); dialog.current?.showModal()}}>
      {tools.area?.name ?? 'Regions'}
    </button>
    <dialog ref={dialog} className="area-sheet" aria-labelledby="area-title" onClose={()=>show(false)}
      onClick={e=>{if(e.target===dialog.current) dialog.current.close()}}>
      <div>
        <div className="area-head"><h2 id="area-title">Regions & coverage</h2>
          <Button level="tertiary" onClick={()=>dialog.current?.close()}>Close</Button></div>
        <div className="area-controls">
          <select aria-label="Continent" value={parent ?? ''} onChange={e=>{select(areas.find(a=>a.name===e.target.value));find('')}}>
            <option value="">World</option>
            {areas.filter(a=>!a.parent).map(a=><option key={a.name}>{a.name}</option>)}
          </select>
          {parent && <select aria-label="Subregion" value={area?.name} onChange={e=>{select(areas.find(a=>a.name===e.target.value));find('')}}>
            <option value={parent}>All subregions</option>
            {areas.filter(a=>a.parent===parent).map(a=><option key={a.name}>{a.name}</option>)}
          </select>}
          <Button level="primary" onClick={()=>apply()}>Explore {area?.name ?? 'world'}</Button>
        </div>
        <p>{list.filter(r=>r.total).length} of {list.length} listed countries have {news?'stories':'conversations'} in the selected window and filters.</p>
        <div className="area-controls">
          <input type="search" placeholder="Find a country" aria-label="Find a country" value={search} onChange={e=>find(e.target.value)}/>
          {tools.publishers && <Chip aria-pressed={gaps} onClick={()=>limit(!gaps)}>Coverage gaps</Chip>}
        </div>
        <p>{tools.publishers ? 'Gaps mean fewer than two known local publishers in our regional news feeds. Counts include temporarily unavailable feeds and exclude outlets with unknown locations.' : 'Publisher locations unavailable for this snapshot.'}</p>
        {!list.length && <p>No countries match. Try a different region or clear your filters.</p>}
        {list.map(({c,id,pubs,total})=><div className="area-row" key={c.code}>
          <div><strong>{c.name}</strong>
            {tools.publishers && <small>{pubs.length===0?'No local publishers':pubs.length===1?'One local publisher · '+pubs[0]:pubs.length+' local publishers · '+pubs.join(', ')}</small>}
          </div>
          {total ? <Button level="tertiary" aria-label={'Open '+c.name} onClick={()=>apply(id)}>
            {total} {news?(total===1?'story':'stories'):(total===1?'conversation':'conversations')} →
          </Button> : <small>No matches</small>}
        </div>)}
      </div>
    </dialog>
  </>
}
