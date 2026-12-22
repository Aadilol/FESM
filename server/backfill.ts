import { sharedPosts } from '../src/origin.ts'
import type { DatabaseSync } from 'node:sqlite'
import { discover, neighbors, type Point } from './discovery.ts'
import { openHistory } from './history.ts'
import { rank, retention, uniquePosts } from './ranking.ts'
import type { Post } from './feeds.ts'
import type { Conversation } from '../src/topics.ts'
import { hour, minute } from '../src/history.ts'

// Seed the time machine once, using only posts published by each historical instant.
// Compute pair similarities once and restrict the graph to each window before clustering.
export function backfill(db: DatabaseSync, points: Point[], now: number) {
  if (!points.length) return
  const archive = openHistory(db)
  const posts = db
    .prepare('SELECT * FROM posts WHERE published>? AND published<=? ORDER BY published DESC,url ASC')
    .all(now - retention, now) as unknown as Post[]
  if (!posts.length) return
  const graph = neighbors(points)
  let previous: Conversation[] = []
  const last = Number(db.prepare('SELECT min(at) AS t FROM timeline WHERE recorded=1').get()?.t ?? now)
  const start = posts[posts.length - 1].published
  for (let t = start; t < Math.min(last, now);) {
    const recent = new Set(
      Array.from(uniquePosts(posts, t))
        .filter((p) => t - p.published < 24 * hour)
        .map((p) => p.url),
    )
    const current = points.filter(
      (p) => recent.has(p.post.url) && p.post.published <= t && p.post.published > t - 24 * hour,
    )
    const groups = discover(current, t, previous, graph)
    previous = groups
    archive.record(
      {
        asOf: t,
        clusters: rank(posts, t),
        feeds: [],
        shared: sharedPosts(
          posts.filter((p) => p.published <= t),
          groups,
        ),
        discovery: { asOf: t, scanned: current.length, groups, state: 'ready' },
      },
      'reconstructed',
    )
    const step = (now - t <= hour ? 1 : now - t <= 6 * hour ? 2 : now - t <= 24 * hour ? 5 : 30) * minute
    t = (Math.floor(t / step) + 1) * step
  }
  db.exec('INSERT OR REPLACE INTO history_seed(id) VALUES(1)')
}

export function needsBackfill(db: DatabaseSync) {
  db.exec('CREATE TABLE IF NOT EXISTS history_seed (id INTEGER PRIMARY KEY)')
  return !db.prepare('SELECT id FROM history_seed WHERE id=1').get()
}
