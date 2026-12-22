import { sections } from '../src/communities.ts'
import type { Post } from './feeds.ts'

// Stable priorities keep repeated scans comparable, without always dropping older posts.
function priority(url: string) {
  let h = 2166136261
  for (let i = 0; i < url.length; i++) h = Math.imul(h ^ url.charCodeAt(i), 16777619)
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d)
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b)
  return (h ^ (h >>> 16)) >>> 0
}

// Allocate one place per community per round and rotate feeds within it.
// Exhausted queues release their share to the remaining feeds.
export function balancedSample(posts: Post[], limit: number) {
  if (posts.length <= limit) return posts
  const queues = new Map<string, Map<string, { post: Post; key: number }[]>>()
  for (const post of posts) {
    const category = sections[post.source] ?? 'Other'
    if (!queues.has(category)) queues.set(category, new Map())
    const feeds = queues.get(category)!
    if (!feeds.has(post.source)) feeds.set(post.source, [])
    feeds.get(post.source)!.push({ post, key: priority(post.url) })
  }
  const groups = [...queues.values()].map((feeds) =>
    [...feeds.values()].map((rows) =>
      rows.sort((a, b) => b.key - a.key || b.post.url.localeCompare(a.post.url)),
    ),
  )
  const chosen = new Set<Post>()
  while (groups.length && chosen.size < limit) {
    const group = groups.shift()!
    const queue = group.shift()!
    chosen.add(queue.pop()!.post)
    if (queue.length) group.push(queue)
    if (group.length) groups.push(group)
  }
  return posts.filter((p) => chosen.has(p))
}
