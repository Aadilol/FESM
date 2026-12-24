import { useEffect, useLayoutEffect, useRef, useState } from 'react'

const scrollAreas = '.mosaic-scroll, .compare-scroll, .briefing, .emerging, .geo-index, .press-deck'

export function useNavigation<View>(key: string, view: View, restore: (view: View) => void) {
  const entries = useRef(new Map<number, { view: View; scroll: number[]; depth: number }>())
  const next = useRef(0)
  const active = useRef(0)
  const previous = useRef<string | undefined>(undefined)
  const restoring = useRef<number | undefined>(undefined)
  const restoreView = useRef(restore)
  const [canGoBack, setCanGoBack] = useState(false)

  useLayoutEffect(() => {
    restoreView.current = restore
    if (restoring.current !== undefined) {
      active.current = restoring.current
      restoring.current = undefined
      const entry = entries.current.get(active.current)!
      document.querySelectorAll(scrollAreas).forEach((node, i) => { node.scrollTop = entry.scroll[i] ?? 0 })
      setCanGoBack(entry.depth > 0)
    } else if (previous.current === undefined) {
      entries.current.set(0, { view, scroll: [], depth: 0 })
      history.replaceState({ ...history.state, fesmEntry: 0 }, '')
    } else if (key !== previous.current) {
      const depth = entries.current.get(active.current)!.depth + 1
      active.current = ++next.current
      entries.current.set(active.current, { view, scroll: [], depth })
      history.pushState({ fesmEntry: active.current }, '')
      setCanGoBack(true)
    }
    previous.current = key
    entries.current.get(active.current)!.view = view
  })

  useEffect(() => {
    const walk = (event: PopStateEvent) => {
      const id = event.state?.fesmEntry
      const entry = entries.current.get(id)
      if (!entry) return
      restoring.current = id
      restoreView.current(entry.view)
    }
    const rememberScroll = () => {
      const entry = entries.current.get(active.current)
      if (entry) entry.scroll = Array.from(document.querySelectorAll(scrollAreas), node => node.scrollTop)
    }
    window.addEventListener('popstate', walk)
    window.addEventListener('scroll', rememberScroll, true)
    return () => {
      window.removeEventListener('popstate', walk)
      window.removeEventListener('scroll', rememberScroll, true)
    }
  }, [])

  return canGoBack
}
