import { useLayoutEffect, type RefObject } from 'react'

const controls = 'button, a[href], input, select, textarea, summary, [tabindex], [contenteditable]'

export function isEditing(target: EventTarget | null) {
  return target instanceof HTMLElement &&
    (target.isContentEditable || !!target.closest('input, textarea, select'))
}

// Custom overlays use the same keyboard and focus behavior as the native dialogs.
export function useModalFocus(panel: RefObject<HTMLElement | null>, active: boolean, initial: string) {
  useLayoutEffect(() => {
    const root = panel.current
    if (!active || !root) return
    const before = document.activeElement
    const siblings = Array.from(root.parentElement?.children ?? [])
      .filter((child): child is HTMLElement => child instanceof HTMLElement && child !== root && !child.inert)
    siblings.forEach(element => { element.inert = true })
    const focusable = () => Array.from(root.querySelectorAll<HTMLElement>(controls)).filter(element =>
      element.tabIndex >= 0 && !element.matches(':disabled') && element.getClientRects().length > 0 &&
      !element.closest('[inert]'))
    const trap = (event: KeyboardEvent) => {
      if (event.key !== 'Tab' || root.querySelector(':popover-open')) return
      const elements = focusable()
      const first = elements[0]
      const last = elements.at(-1)
      const focused = document.activeElement
      if (!first || !last) {
        event.preventDefault()
        root.focus()
      } else if (focused === root || !root.contains(focused) || focused === (event.shiftKey ? first : last)) {
        event.preventDefault()
        ;(event.shiftKey ? last : first).focus()
      }
    }
    root.addEventListener('keydown', trap)
    const start = root.querySelector<HTMLElement>(initial) ?? focusable()[0] ?? root
    start.focus({preventScroll: true})
    return () => {
      root.removeEventListener('keydown', trap)
      siblings.forEach(element => { element.inert = false })
      if (before instanceof HTMLElement && before.isConnected && !before.closest('[inert]')) {
        before.focus({preventScroll:true})
      } else document.querySelector<HTMLElement>('nav [aria-current=page]')?.focus({preventScroll:true})
    }
  }, [panel, active, initial])
}
