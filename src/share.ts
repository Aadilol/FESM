type WindowHours = 1 | 6 | 24 | 168
import { sections } from './news.ts'

// A stable, non-secret identifier based on the publisher URL or conversation key.
export function shareId(value: string) {
  let a = 2166136261, b = 5381
  for (const ch of value) {
    const n = ch.codePointAt(0)!
    a = Math.imul(a ^ n, 16777619)
    b = Math.imul(b, 33) ^ n
  }
  return [a,b].map(v => (v >>> 0).toString(16).padStart(8, '0')).join('')
}

export function sharedView(params: URLSearchParams) {
  const country = params.get('country') ?? ''
  const story = params.get('story') ?? ''
  const brief = params.get('brief') ?? ''
  const trace = params.get('trace') ?? ''
  if (!country && !brief && !trace && !story) return
  const id = /^[a-f0-9]{16}$/
  if (country ? !/^[A-Z]{2}$/.test(country) || (story && !id.test(story)) || brief || trace
    : story || !id.test(brief || trace) || (brief && trace)) return
  const hours = Number(params.get('hours'))
  const depth = Number(params.get('depth'))
  const at = Number(params.get('at'))
  const section = params.get('section') ?? ''
  return { country, story, brief, trace, depth: [1,6,24,168].includes(depth) ? depth as WindowHours : undefined, hours: ([1,6,24,168].includes(hours) ? hours : 24) as WindowHours,
    at: Number.isSafeInteger(at) && at > 0 ? at : 0,
    section: sections.includes(section) ? section : 'All news',
    local: params.has('local'), high: params.has('high'), cross: params.has('cross') }
}
