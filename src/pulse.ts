import { createContext, useContext, useEffect, useState } from 'react'
import { topics, type Snapshot } from './topics.ts'

const embedded = document.getElementById('snapshot')?.textContent
const saved: Snapshot | undefined = embedded ? JSON.parse(embedded) : undefined
export const offline = !!saved
const empty: Snapshot = {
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

export function usePulse(paused: boolean) {
  const [data, setData] = useState<Snapshot>(() => saved ?? empty)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [loaded, setLoaded] = useState(offline)
  useEffect(() => {
    if (offline || (paused && loaded)) return
    const abort = new AbortController()
    let timer: number
    async function poll() {
      let delay = 30000
      try {
        const res = await fetch('/api/pulse', {
          signal: AbortSignal.any([abort.signal, AbortSignal.timeout(10000)]),
        })
        if (!res.ok) throw Error()
        const next: Snapshot = await res.json()
        if (next.clusters.length !== topics.length) throw Error()
        if (abort.signal.aborted) return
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
        setError(true)
      }
      timer = window.setTimeout(poll, delay)
    }
    void poll()
    return () => {
      abort.abort()
      window.clearTimeout(timer)
    }
  }, [paused && loaded, attempt])
  const ready = data.clusters.some((c) => c.count)
  return {
    data,
    error,
    ready,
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
