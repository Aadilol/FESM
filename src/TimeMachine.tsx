import { useEffect, useRef, useState } from 'react'
import {
  advance,
  frameAt,
  hour,
  snapshotAt,
  minute,
  mergeArchive,
  windowFrames,
  type Archive,
  type Moment,
  type RangeHours,
} from './history.ts'
import { offline, useVisible } from './pulse.ts'
const saved = document.getElementById('archive')?.textContent
export const stamp = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})
export function localValue(t: number) {
  const d = new Date(t)
  return new Date(t - d.getTimezoneOffset() * minute).toISOString().slice(0, 16)
}

export function useTimeMachine(live: boolean, initial: RangeHours = 24) {
  const visible = useVisible()
  const cache = useRef<{ hours: RangeHours; version: string | null; frames: Moment[] } | null>(null)
  const restoreAt = useRef<number | undefined>(undefined)
  const [hours, setHours] = useState<RangeHours>(initial)
  const [frames, setFrames] = useState<Moment[]>([])
  const [first, setFirst] = useState(0)
  const [at, seek] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const end = frames.at(-1)?.asOf ?? 0
  const start = end ? Math.max(0, end - hours * hour) : 0
  const index = frameAt(frames, at)
  const moment = snapshotAt(frames, at)
  useEffect(() => {
    if (!visible && !offline) return
    if (!live && cache.current?.hours === hours) {
      setLoading(false)
      return
    }
    const controller = new AbortController()
    const prior = cache.current?.hours === hours ? cache.current : null
    if (!prior) setLoading(true)
    setError(false)
    async function load() {
      try {
        let version: string | null = null
        let archive: Archive
        if (saved) archive = JSON.parse(saved)
        else {
          if (offline) throw Error()
          const base = prior?.version ? '&base=' + encodeURIComponent(prior.version) : ''
          const result = await fetch('/api/history?hours=' + hours + base, {
            cache: 'no-store',
            signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
          })
          if (!result.ok) throw Error()
          if (result.status === 204 && prior) return
          version = result.headers.get('X-FESM-Version')
          archive = await result.json()
        }
        if (controller.signal.aborted) return
        const frames = mergeArchive(prior?.frames ?? [], archive)
        const items = windowFrames(frames, hours)
        cache.current = { hours, version, frames }
        setFrames(items)
        setFirst(archive.first)
        const end = items.at(-1)?.asOf ?? 0
        const requested = restoreAt.current
        restoreAt.current = undefined
        seek(requested === undefined ? end : Math.min(end, Math.max(end - hours * hour, requested)))
      } catch {
        if (!controller.signal.aborted) {
          cache.current = null
          setError(true)
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }
    void load()
    return () => controller.abort()
  }, [hours, attempt, visible || offline, live || offline])

  useEffect(() => {
    if (!playing || start >= end) return
    let last = performance.now(),
      raf = 0
    let cursor = at
    function frame(now: number) {
      if (now - last >= 40) {
        cursor = advance(cursor, Math.min(250, now - last), start, end, speed)
        last = now
        seek(cursor)
      }
      if (cursor >= end) setPlaying(false)
      else raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [playing, speed, start, end])

  useEffect(() => {
    if (!live || offline || !visible) return
    const timer = setInterval(() => setAttempt((n) => n + 1), 60000)
    return () => clearInterval(timer)
  }, [live, visible])
  function jump(t: number) {
    setPlaying(false)
    seek(Math.min(end, Math.max(start, t)))
  }
  const canPlay = !loading && !error && frames.length >= 2 && start < end
  function toggle() {
    if (!canPlay) return
    if (!playing && at >= end) seek(start)
    setPlaying(!playing)
  }
  function changeRange(h: RangeHours, requested?: number) {
    restoreAt.current = requested === 0 ? restoreAt.current : requested
    if (h === hours) {
      if (!loading) {
        restoreAt.current = undefined
        if (requested !== undefined) jump(requested)
      }
      return
    }
    setPlaying(false)
    // Never show the old archive under a new range during a slow or failed request.
    cache.current = null
    setFrames([])
    setFirst(0)
    seek(0)
    setLoading(true)
    setHours(h)
  }
  return {
    hours,
    changeRange,
    canPlay,
    playing,
    toggle,
    pause: () => setPlaying(false),
    at,
    jump,
    speed,
    setSpeed,
    start,
    end,
    frames,
    first,
    index,
    moment,
    loading,
    error,
    retry: () => setAttempt((v) => v + 1),
  }
}
