import { createContext, useContext, useState } from 'react'
import { shareId } from './share.ts'
import { offline } from './pulse.ts'

export const ShareContext = createContext({ depth: 24, hours: 24, at: 0, section: 'All news', local: false, high: false, cross: false })

type Props = { title: string; country?: string; story?: string; brief?: string; trace?: string; edition?: number; extended?: boolean }
export function Share({ title, country, story, brief, trace, edition, extended }: Props) {
  const context = useContext(ShareContext)
  const [manual, setManual] = useState('')
  const [copied, setCopied] = useState(false)
  if (offline) return null
  const label = story ? 'Share story' : edition ? 'Share edition' : country ? 'Share country' : trace ? 'Share trace' : 'Share brief'
  async function share() {
    setManual('')
    const link = new URL('/', location.origin)
    const p = link.searchParams
    if (edition) {
      p.set('edition',String(edition))
      if (extended) p.set('length','extended')
    } else {
      p.set('hours', String(context.hours))
      if (context.at) {
        p.set('at', String(context.at))
        p.set('depth', String(context.depth))
      }
    }
    if (country && !edition) p.set('country', country)
    if (story) p.set(edition ? 'feature' : 'story', shareId(story))
    if (brief) p.set('brief', shareId(brief))
    if (trace) p.set('trace', shareId(trace))
    if (country && !story) {
      if (context.section !== 'All news') p.set('section', context.section)
      for (const key of ['local','high','cross'] as const) if (context[key]) p.set(key, '1')
    }
    const url = link.href
    if (navigator.share) {
      try { await navigator.share({ title, url }); return }
      catch (error) { if (error instanceof Error && error.name === 'AbortError') return }
    }
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setTimeout(() => setCopied(false), 2400)
    } catch { setManual(url) }
  }
  return <>
    <button className="action tertiary share-link" onClick={share} aria-live="polite">
      {copied ? 'Link copied' : label}
    </button>
    {manual && <input className="share-field" autoFocus readOnly aria-label="Copy this link" value={manual}
      onFocus={e => e.currentTarget.select()} onClick={e => e.currentTarget.select()} onBlur={() => setManual('')} />}
  </>
}
