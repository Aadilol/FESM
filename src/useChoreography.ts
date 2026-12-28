import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { blend, nextDeck, swapInterval } from './choreography.ts'
import type { Entry } from './Card.tsx'

export function usePanels(enabled:boolean, leftClosed:boolean, rightClosed:boolean) {
  const left = Number(leftClosed), right = Number(rightClosed)
  const [position,setPosition] = useState({left,right})
  const last = useRef(position)
  useLayoutEffect(() => {
    const from = last.current
    const publish = (value:typeof from) => { last.current = value; setPosition(value) }
    if (from.left === left && from.right === right) return
    if (!enabled || document.hidden) {
      publish({left,right})
      return
    }
    const start = performance.now()
    const duration = 320 * Math.max(Math.abs(from.left-left), Math.abs(from.right-right))
    let frame = requestAnimationFrame(draw)
    function draw(now:number) {
      const t = Math.max(0,(now-start)/duration)
      if (t >= 1) return publish({left,right})
      const f = t*t*(3-2*t)
      publish({left:blend(from.left,left,f), right:blend(from.right,right,f)})
      frame = requestAnimationFrame(draw)
    }
    return () => cancelAnimationFrame(frame)
  },[left,right,enabled])
  return enabled ? position : {left:0,right:0}
}

export function useStaggeredCards(wanted:Entry[], context:string, frozen:boolean, instant:boolean) {
  const deck = useRef({context, cards:wanted})
  const [revision,refresh] = useState(0)
  const since = useRef(new Map<string,number>())
  const nextSwap = useRef(0)
  const shown = deck.current
  const reset = instant || shown.context !== context || !shown.cards.length || !wanted.length
  useLayoutEffect(() => {
    if (reset) {
      deck.current = {context,cards:wanted}
      const now = performance.now()
      since.current = new Map(wanted.map(entry => [entry.post.url,now]))
      nextSwap.current = now + swapInterval
    }
  },[reset,context,wanted])
  useEffect(() => {
    if (frozen) nextSwap.current = performance.now() + swapInterval
    if (reset || frozen) return
    const plan = nextDeck(shown.cards,wanted,since.current)
    if (!plan) return
    const timer = window.setTimeout(() => {
      const now = performance.now()
      nextSwap.current = now + swapInterval
      since.current = new Map(plan.cards.map(entry =>
        [entry.post.url,since.current.get(entry.post.url) ?? now]))
      deck.current = {context,cards:plan.cards}
      refresh(n => n+1)
    },Math.max(0, Math.max(nextSwap.current,plan.earliest)-performance.now()))
    return () => clearTimeout(timer)
  },[context,wanted,reset,frozen,shown,revision])
  if (reset) return wanted
  if (frozen) return shown.cards
  // Refresh metadata and image fallbacks without remounting unchanged stories.
  const fresh = new Map(wanted.map(entry => [entry.post.url,entry]))
  return shown.cards.map(entry => fresh.get(entry.post.url) ?? entry)
}
