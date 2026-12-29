import { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { topics, type Snapshot } from './topics.ts'
import type { Evidence } from './evolution.ts'

const embedded = document.getElementById('snapshot')?.textContent
const saved: Snapshot | undefined = embedded ? JSON.parse(embedded) : undefined
export const offline = !!saved
export const publicSnapshotDate = document.querySelector<HTMLMetaElement>('meta[name="fesm-public-snapshot"]')?.content
const storyHistory = offline && document.getElementById('story-history')?.textContent
export const savedStoryHistory: Readonly<Record<string, Evidence[]>> =
  storyHistory ? JSON.parse(storyHistory) : {}
export const emptySnapshot: Snapshot = {
  asOf: 0,
  feeds: [],
  discovery: { asOf: 0, scanned: 0, groups: [], state: 'pending' },
  clusters: topics.map((_, id) => ({
    id,
    count: 0,
    stories: [],
    history: Array(24).fill(0),
    sources: [],
    score: 0,
    change: null,
  })),
}

function subscribeVisible(change: () => void) {
  document.addEventListener('visibilitychange', change)
  return () => document.removeEventListener('visibilitychange', change)
}

export function useVisible() {
  return useSyncExternalStore(subscribeVisible, () => !document.hidden)
}

export function usePulse(paused: boolean) {
  const visible = useVisible()
  const cached = useRef<{ tag: string | null; data: Snapshot } | null>(null)
  const [data, setData] = useState<Snapshot>(() => saved ?? emptySnapshot)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [loaded, setLoaded] = useState(offline)
  useEffect(() => {
    if (!visible || offline || (paused && loaded)) return
    const abort = new AbortController()
    let timer: number
    async function poll() {
      let delay = 60000
      try {
        const previous = cached.current
        const res = await fetch('/api/pulse', {
          cache: 'no-store',
          headers: previous?.tag ? { 'If-None-Match': previous.tag } : {},
          signal: AbortSignal.any([abort.signal, AbortSignal.timeout(10000)]),
        })
        if (!res.ok && res.status !== 304) throw Error()
        const next: Snapshot = res.status === 304 ? previous!.data : await res.json()
        if (next.clusters.length !== topics.length) throw Error()
        if (abort.signal.aborted) return
        if (res.status !== 304) cached.current = { tag: res.headers.get('etag'), data: next }
        setData(next)
        setError(false)
        const initializing = next.feeds.some((f) => !f.lastSuccess && !f.error)
        if (
          initializing ||
          (!next.discovery.asOf && ['pending', 'indexing'].includes(next.discovery.state))
        )
          delay = 2500
        else setLoaded(true)
      } catch {
        if (abort.signal.aborted) return
        delay = 15000
        setError(true)
      }
      timer = window.setTimeout(poll, delay)
    }
    void poll()
    return () => {
      abort.abort()
      window.clearTimeout(timer)
    }
  }, [paused && loaded, attempt, visible])
  const ready = data.clusters.some((c) => c.count)
  return {
    data,
    error,
    ready,
    loaded,
    refresh: () => {
      setLoaded(false)
      setAttempt((v) => v + 1)
    },
  }
}

export function ageText(published: number, now = saved?.asOf ?? Date.now()) {
  const mins = Math.max(0, Math.floor((now - published) / 60000))
  return mins < 1
    ? 'just now'
    : mins < 60
      ? mins + 'm ago'
      : mins < 1440
        ? Math.floor(mins / 60) + 'h ago'
        : Math.floor(mins / 1440) + 'd ago'
}

export const Clock = createContext<number | undefined>(undefined)
export function useAge() {
  const now = useContext(Clock)
  return (published: number) => ageText(published, now)
}
