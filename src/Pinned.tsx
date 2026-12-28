import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { Pin as PinIcon, X } from 'lucide-react'
import { newestPost, newStoryPin, readPins, refreshPins, resolvePins, sameStory, type Pin, type PinRow } from './pins.ts'
import type { NewsReport } from './news.ts'
import type { Conversation, Snapshot } from './topics.ts'
import { Button, Link } from './UI.tsx'
import { stamp } from './TimeMachine.tsx'
import { preference, remember } from './preferences.ts'
import './pins.css'

const storageKey = 'fesm-pins-v1'

export function usePins(snapshot:Snapshot) {
  const [pins,setPins] = useState(() => readPins(preference(storageKey)))
  const rows = useMemo(() => pins.length ? resolvePins(pins,snapshot) : [],[pins,snapshot])
  useEffect(() => {
    if (!rows.length) return
    const refreshed = refreshPins(rows,snapshot)
    // Never overwrite a concurrent toggle or an open timestamp.
    setPins(current => current !== pins || refreshed.every((pin,i) => pin === pins[i]) ? current : refreshed)
  },[pins,rows,snapshot])
  useEffect(() => { remember(storageKey,JSON.stringify(pins)) },[pins])

  function mark(test:(pin:Pin) => boolean, at:number) {
    setPins(current => {
      if (!current.some(pin => test(pin) && pin.through < at)) return current
      return current.map(pin => test(pin) && pin.through < at ? {...pin,through:at} : pin)
    })
  }
  return {
    rows,
    hasStory: (report:NewsReport) => pins.some(pin => pin.kind === 'story' && sameStory(pin,report)),
    hasConversation: (group:Conversation) => pins.some(pin => pin.kind === 'conversation' && pin.key === group.key),
    openStory: (report:NewsReport,at:number) => mark(pin => pin.kind === 'story' && sameStory(pin,report),at),
    openConversation: (group:Conversation,at:number) => mark(pin => pin.kind === 'conversation' && pin.key === group.key,at),
    toggleStory(report:NewsReport,at:number) {
      setPins(current => {
        const matches = (pin:Pin) => pin.kind === 'story' && sameStory(pin,report)
        return current.some(matches) ? current.filter(pin => !matches(pin)) : [newStoryPin(report,at),...current]
      })
    },
    toggleConversation(group:Conversation,at:number) {
      const last = newestPost(group,at)
      if (!last) return
      setPins(current => {
        const matches = (pin:Pin) => pin.kind === 'conversation' && pin.key === group.key
        return current.some(matches) ? current.filter(pin => !matches(pin)) :
          [{id:'conversation:'+group.key,kind:'conversation',key:group.key,title:group.name,last,through:at},...current]
      })
    },
    remove(id:string) { setPins(current => current.filter(pin => pin.id !== id)) },
  }
}

export const PinsContext = createContext<ReturnType<typeof usePins>|null>(null)

export function ConversationPinButton({group,at}:{group:Conversation;at:number}) {
  const pins = useContext(PinsContext)
  if (!pins) return null
  const saved = pins.hasConversation(group)
  return <Button aria-pressed={saved} onClick={() => pins.toggleConversation(group,at)}>
    {saved ? 'Unpin conversation' : 'Pin conversation'}
  </Button>
}

function titleFor(row:PinRow) {
  return 'report' in row ? row.report.title : row.group?.name ?? row.pin.title
}

function PinEntry({row,open,remove}:{row:PinRow;open:()=>void;remove:()=>void}) {
  const title = titleFor(row)
  const available = 'report' in row || !!row.group
  const status = row.change ?? ('report' in row
    ? row.current ? 'No new reports' : 'Last report · ' + stamp.format(row.report.published)
    : row.group ? 'No new posts' : 'Last post · ' + stamp.format(row.pin.last.published))
  const content = <><strong>{title}{!available && ' ↗'}</strong><span data-change={!!row.change}>{status}</span></>
  return <li className="pinned-entry">
    {available ? <button className="pinned-open" onClick={open}>{content}</button>
      : 'last' in row.pin && <Link className="pinned-open" href={row.pin.last.url}
        aria-label={title + ' · Open last post ↗'}>{content}</Link>}
    <button className="pinned-remove" aria-label={'Unpin '+title} onClick={remove}><X size={16} aria-hidden="true"/></button>
  </li>
}

export function PinnedTray({rows,compact,open,remove}:{
  rows:PinRow[]; compact:boolean; open:(row:PinRow) => void; remove:(id:string) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const tray = useRef<HTMLElement>(null)
  const grouped = compact || rows.length > 3
  const [show,setShow] = useState(false)
  const unread = rows.filter(row => row.change).length
  useEffect(() => {
    if (!rows.length && show) {
      dialog.current?.close()
      setShow(false)
    }
  },[rows.length,show])
  function dismiss() { dialog.current?.close() }
  function removePin(id:string) {
    remove(id)
    requestAnimationFrame(() => {
      const region = dialog.current?.open ? dialog.current : tray.current
      const target = region?.querySelector<HTMLElement>('.pinned-open, .pinned-group, .pinned-close')
      ;(target ?? document.querySelector<HTMLElement>('nav [aria-current=page]'))?.focus({preventScroll:true})
    })
  }
  const list = <ul className="pinned-list">{rows.map(row => <PinEntry key={row.pin.id} row={row}
    open={() => { dismiss(); open(row) }} remove={() => removePin(row.pin.id)}/>)}</ul>
  return <>
    {!!rows.length && <aside className="pinned-tray" ref={tray} aria-label="Pinned stories and conversations">
      {grouped ? <Button className="pinned-group" aria-haspopup="dialog" onClick={() => {
        dialog.current?.showModal()
        setShow(true)
      }}>
        <PinIcon size={15} aria-hidden="true"/> Pinned · {rows.length}
        {!!unread && <span className="pinned-unread">{unread} updated</span>}
      </Button> : list}
    </aside>}
    <dialog className="pinned-dialog" ref={dialog} aria-labelledby="pinned-heading"
      onClose={() => setShow(false)} onClick={e => { if (e.target === e.currentTarget) dismiss() }}>
      {show && <div>
        <div className="pinned-heading">
          <h2 id="pinned-heading">Pinned</h2>
          <Button className="pinned-close" level="tertiary" autoFocus onClick={dismiss}>Close</Button>
        </div>
        {list}
      </div>}
    </dialog>
  </>
}
