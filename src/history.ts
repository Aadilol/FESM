import { topics, type Cluster } from './topics.ts'
import type { Coverage } from './communities.ts'
import type { Conversation, Snapshot, Story } from './topics.ts'

export const minute = 60000
export const hour = minute * 60
export const historyGap = hour / 2
export const ranges = [1, 6, 24, 168, 720] as const
export type RangeHours = (typeof ranges)[number]
export interface Moment extends Snapshot {
  kind: 'recorded' | 'reconstructed'
}
export type PackedFrame = Omit<Moment, 'clusters' | 'discovery' | 'coverage'> & {
  coverage?: (Omit<Coverage, 'examples'> & { examples: number[][] })[]
  clusters: (Omit<Moment['clusters'][number], 'stories'> & { stories: number[] })[]
  discovery: Omit<Moment['discovery'], 'groups'> & {
    groups: (Omit<Moment['discovery']['groups'][number], 'stories'> & { stories: number[] })[]
  }
}
export interface Archive {
  first: number
  stories: Story[]
  frames: PackedFrame[]
}

// An archived headline can occur in many snapshots. Retain edits as separate versions.
export function pack(moments: Moment[], first: number): Archive {
  const stories: Story[] = []
  const ids = new Map<string, number>()
  function encode(story: Story) {
    const key = JSON.stringify(story)
    let id = ids.get(key)
    if (id === undefined) {
      id = stories.length
      stories.push(story)
      ids.set(key, id)
    }
    return id
  }
  const frames = moments.map((m) => ({
    ...m,
    coverage: m.coverage?.map((c) => ({ ...c, examples: c.examples.map((list) => list.map(encode)) })),
    clusters: m.clusters.map((c) => ({ ...c, stories: c.stories.map(encode) })),
    discovery: {
      ...m.discovery,
      groups: m.discovery.groups.map((g) => ({ ...g, stories: g.stories.map(encode) })),
    },
  }))
  return { first, stories, frames }
}

function restoreClusters(saved: Cluster[]) {
  // Topic IDs are append-only. Saved snapshots predate some continents.
  return topics.map((_, id) => saved[id] ?? {
    id, count: 0, history: Array(24).fill(0), stories: [], sources: [], score: 0, change: null,
  })
}

export function unpack(archive: Archive): Moment[] {
  const decode = (id: number) => archive.stories[id]
  return archive.frames.map((f) => ({
    ...f,
    coverage: f.coverage?.map((c) => ({ ...c, examples: c.examples.map((list) => list.map(decode)) })),
    clusters: restoreClusters(f.clusters.map((c) => ({ ...c, stories: c.stories.map(decode) }))),
    discovery: {
      ...f.discovery,
      groups: f.discovery.groups.map((g) => ({ ...g, stories: g.stories.map(decode) })),
    },
  }))
}

// Each patch has its own story dictionary. Decode before combining with older frames.
export function mergeArchive(previous: Moment[], archive: Archive & { order?: number[] }) {
  const added = unpack(archive)
  if (!archive.order) return added
  const byTime = new Map(previous.map(frame => [frame.asOf, frame]))
  for (const frame of added) byTime.set(frame.asOf, frame)
  return archive.order.map(time => {
    const frame = byTime.get(time)
    if (!frame) throw Error('Incomplete history update')
    return frame
  })
}

// Snap backward. An event must not appear before the instant it was captured.
export function frameAt(frames: Moment[], at: number) {
  let lo = 0,
    hi = frames.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (frames[mid].asOf <= at) lo = mid + 1
    else hi = mid
  }
  return Math.max(0, lo - 1)
}
export function snapshotAt(frames: Moment[], time: number) {
  const frame = frames[frameAt(frames, time)]
  return frame && frame.asOf <= time ? frame : undefined
}

export function windowFrames(all: Moment[], hours: RangeHours) {
  if (!all.length) return []
  const from = all[all.length - 1].asOf - hours * hour
  const index = frameAt(all, from)
  return all.slice(all[index].asOf < from ? index + 1 : index)
}

export function advance(at: number, elapsedMs: number, start: number, end: number, speed: number) {
  return Math.min(end, at + (elapsedMs * speed * (end - start)) / 60000)
}

// Rebuilt groups and recorded groups can have different IDs. Follow the same
// overlap rule as discovery when crossing that boundary, never the label alone.
export function trackConversation(frames: Moment[], target?: Conversation) {
  if (!target) return []
  const keys = new Set([target.key])
  const boundary = frames.findIndex((f) => f.kind === 'recorded')
  if (boundary > 0) {
    const before = frames[boundary - 1].discovery.groups
    const after = frames[boundary].discovery.groups
    const anchor = before.find((g) => g.key === target.key) ?? after.find((g) => g.key === target.key)
    if (anchor) {
      const urls = new Set(anchor.stories.map((s) => s.url))
      const candidates = before.includes(anchor) ? after : before
      let best = anchor.key
      let count = 1
      for (const g of candidates) {
        if (g.key === anchor.key) {
          best = g.key
          break
        }
        const shared = g.stories.filter((s) => urls.has(s.url)).length
        if (shared > count && shared * 2 >= Math.min(g.stories.length, urls.size)) {
          best = g.key
          count = shared
        }
      }
      keys.add(best)
    }
  }
  // Within each archive, the discovery worker already maintains stable IDs.
  return frames.map((f) => f.discovery.groups.find((g) => keys.has(g.key)))
}
