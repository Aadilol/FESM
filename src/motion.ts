import { flushSync } from 'react-dom'

let current: ViewTransition | undefined

// Only user-initiated page changes take snapshots. Live updates remain immediate.
export function transitionPage(kind: 'page' | 'brief', direction: number, update: () => void) {
  current?.skipTransition()
  current = undefined
  const root = document.documentElement
  delete root.dataset.motion
  delete root.dataset.direction
  if (!direction || !document.startViewTransition || document.hidden ||
      matchMedia('(prefers-reduced-motion: reduce)').matches) {
    update()
    return
  }
  root.dataset.motion = kind
  root.dataset.direction = direction > 0 ? 'forward' : 'backward'
  const transition = document.startViewTransition(() => {
    // A faster click may have superseded this snapshot.
    if (current === transition) flushSync(update)
  })
  current = transition
  // Skipping a transition before its first paint rejects ready even when the update succeeds.
  void transition.ready.catch(error => {
    if (error.name !== 'AbortError') console.warn('Page transition unavailable', error)
  })
  void transition.finished.finally(() => {
    if (current !== transition) return
    current = undefined
    delete root.dataset.motion
    delete root.dataset.direction
  })
}
