import { useLayoutEffect, useRef, type RefObject } from 'react'

type Options = { opener?: HTMLElement; modal?: boolean }

export function usePanelTransition<T extends HTMLElement>(panel:RefObject<T|null>, {opener,modal}:Options) {
  const animation = useRef<Animation | undefined>(undefined)
  const closing = useRef(false)
  const source = useRef<HTMLElement | undefined>(undefined)

  function restingFrame(element:HTMLElement) {
    const bounds = element.getBoundingClientRect()
    const anchor = source.current
    if (anchor?.isConnected && anchor.getClientRects().length) {
      const from = anchor.getBoundingClientRect()
      const limit = (value:number, max:number) => Math.round(Math.max(-max,Math.min(max,value)))
      const x = limit((from.left + from.width/2 - bounds.left - bounds.width/2)*.24, 80)
      const y = limit((from.top + from.height/2 - bounds.top - bounds.height/2)*.24, 56)
      return { transform:'translate('+x+'px,'+y+'px) scale(.97)', opacity:0 }
    }
    return {transform:'translateY(24px)',opacity:0}
  }

  useLayoutEffect(() => {
    const element = panel.current
    if (!element) return
    const active = document.activeElement
    source.current = opener ?? (active instanceof HTMLElement && active !== document.body ? active : undefined)
    if (modal && element instanceof HTMLDialogElement && !element.open) element.showModal()
    if (typeof element.animate === 'function' && !document.hidden) {
      animation.current = element.animate([restingFrame(element),{ transform:'none', opacity:1 }],
        {duration:240,easing:'cubic-bezier(.2,.72,.24,1)'})
    }
    return () => { animation.current?.cancel() }
  }, [panel,modal,opener])

  function dismiss(done:() => void) {
    const element = panel.current
    if (!element || closing.current) return
    closing.current = true
    element.dataset.closing = 'true'
    if (typeof element.animate !== 'function' || document.hidden) {
      done()
      return
    }
    const current = getComputedStyle(element)
    const from = {transform:current.transform,opacity:current.opacity}
    animation.current?.cancel()
    animation.current = element.animate([from,restingFrame(element)],
      {duration:170,easing:'cubic-bezier(.4,0,1,1)',fill:'forwards'})
    void animation.current.finished.then(() => { if (element.isConnected) done() }, () => {})
  }

  return dismiss
}
