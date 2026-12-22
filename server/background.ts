import type { Point } from './discovery.ts'
import type { Conversation } from '../src/topics.ts'
import { hour } from '../src/history.ts'

// Compare a new cluster with the surrounding corpus even if it didn't make
// the discovery list yesterday. Never add those looser matches to its evidence.
export function background(groups: Conversation[], points: Point[], now: number) {
  const lookup = new Map(points.map((p) => [p.post.url, p]))
  for (const group of groups) {
    const urls = new Set(group.stories.map((s) => s.url))
    const members = group.stories
      .map((s) => lookup.get(s.url))
      .filter((p): p is Point => !!p && p.post.published <= now)
    if (!members.length) continue
    const center = new Float64Array(members[0].vector.length)
    for (const p of members) for (let i = 0; i < center.length; i++) center[i] += p.vector[i]
    const norm = Math.hypot(...center)
    if (!norm) continue
    const counts: number[] = Array(12).fill(0)
    for (const { post, vector } of points) {
      const age = now - post.published
      if (age < 2 * hour || age >= 24 * hour || urls.has(post.url)) continue
      let dot = 0
      for (let i = 0; i < center.length; i++) dot += center[i] * vector[i]
      if (dot / norm >= 0.61) counts[11 - Math.floor(age / (2 * hour))]++
    }
    group.background = counts
  }
}
