import { createHash } from 'node:crypto'
import { HOUR, classify } from './ranking.ts'
import type { Post } from './feeds.ts'
import type { Conversation } from '../src/topics.ts'

export interface Point {
  post: Post
  vector: Float32Array
}

function dot(a: Float32Array, b: Float32Array) {
  let sum = 0
  for (let k = 0; k < a.length; k++) sum += a[k] * b[k]
  return sum
}

function publisher(post: Post) {
  const url = new URL(post.url)
  const host = url.hostname.replace(/^www\./, '')
  if (['dev.to', 'github.com', 'medium.com'].includes(host))
    return host + '/' + url.pathname.split('/')[1].toLowerCase()
  return host
}

const filler = new Set(
  'i me my we our they it them why what when where who how can could should would to from for the of in an are is has and at a if but this that not your you about using use used as now on new build built make made do does with or by more from like than after into before just was no its all my their day one every first get over without need ways based which real simple free open source best vs here hn ask show tell part these out new guide year tools tool today world future right will be have been go time 2026 2027'.split(
    ' ',
  ),
)
function words(title: string) {
  return title.match(/[a-zA-Z][a-zA-Z0-9]*(?:[-.][a-zA-Z0-9]+)*/g) ?? []
}
function similarTitle(a: Set<string>, b: Set<string>) {
  let shared = 0
  for (const t of a) if (b.has(t)) shared++
  return shared / Math.max(1, Math.max(a.size, b.size)) >= 0.67
}

function phrases(title: string) {
  const dict = new Map<string, string>()
  const tokens = words(title.replace(/([a-z])-([a-z])/gi, '$1 $2'))
  for (let i = 0; i < tokens.length; i++) {
    for (let length = 1; length <= 3 && i + length <= tokens.length; length++) {
      const last = tokens[i + length - 1].toLowerCase()
      if (filler.has(last) || last.length < 2) break
      const label = tokens.slice(i, i + length).join(' ')
      if (label.length > 42) break
      dict.set(label.toLowerCase().replace(/(?<!s)s$/, ''), label)
    }
  }
  return dict
}

function groupName(members: number[], terms: Map<string, string>[], df: Map<string, number>) {
  const labels = new Map<string, { hits: number; label: string }>()
  for (const i of members)
    for (const [key, label] of terms[i]) {
      const found = labels.get(key)
      if (found) {
        found.hits++
        if (label.endsWith('s')) found.label = label
      } else labels.set(key, { hits: 1, label })
    }
  let best = '',
    score = 0
  for (const [key, { hits, label }] of labels) {
    if (hits < 2 || label.length < 3 || /^(code|core|agents?|brain|tools?)$/i.test(label)) continue
    const weight = Math.log((terms.length + 1) / (1 + df.get(key)!)) + 0.35
    const quality =
      hits ** 0.78 * weight * (label.length > 4 ? 1.08 : 1) * (1 + 0.68 * (label.split(' ').length - 1))
    if (quality > score) {
      score = quality
      best = label
    }
  }
  return best ? best[0].toUpperCase() + best.slice(1) : ''
}

export function conversationTitle(name: string | undefined, titles: string[]) {
  const clean = titles.map((t) => t.replace(/^(ask|show) hn: /i, '').trim())
  const words = name?.toLowerCase().split(' ') ?? []
  const fragment =
    /(?: passes| the| and| of| for| shuts? down| pulls? out| takes? over| launches?| unveils?| announces?| to| on| in| with| from| by| says?| hits?)$/i
  if (
    name &&
    words.length >= 2 &&
    new Set(words).size > 1 &&
    !/^(own goals|small saas)$/i.test(name) &&
    !fragment.test(name)
  )
    return name
  // Keep the complete object of a verb. Prefer a compact editorial title to a social caption.
  const first = clean[0]
  if (first.length <= 110 && !/[#\n]|https?:|^(happy|i |my |we )/i.test(first)) return first
  return (
    clean
      .filter(
        (t) =>
          !/[#\n]|https?:|^(happy|i |my |we )/i.test(t) &&
          t.length >= 5 &&
          t.length <= 110 &&
          !fragment.test(t),
      )
      .sort((a, b) => a.length - b.length)[0] ?? first
  )
}

export function trendFor(times: number[], now: number) {
  const recent = times.filter((t) => now - t < 2 * HOUR).length
  const previous = times.filter((t) => now - t >= 2 * HOUR && now - t < 4 * HOUR).length
  const trend: Conversation['trend'] =
    recent >= 3 && recent === times.length
      ? 'New'
      : recent >= 2 && recent > previous
        ? 'Rising'
        : 'Active'
  return { recent, previous, trend }
}

export function neighbors(points: Point[]) {
  const graph = new Map(points.map((p) => [p, new Map<Point, number>()]))
  for (let i = 0; i < points.length; i++)
    for (let j = i + 1; j < points.length; j++) {
      const a = points[i],
        b = points[j]
      if (Math.abs(a.post.published - b.post.published) >= 24 * HOUR) continue
      const similarity = dot(a.vector, b.vector)
      if (similarity < 0.56) continue
      graph.get(a)!.set(b, similarity)
      graph.get(b)!.set(a, similarity)
    }
  return graph
}

export function discover(
  input: Point[],
  now: number,
  existing: Conversation[] = [],
  cached?: ReturnType<typeof neighbors>,
): Conversation[] {
  // The English encoder can produce misleadingly similar vectors for unsupported scripts.
  const points = input
    .filter(({ post }) => {
      const letters = post.title.match(/\p{L}/gu)?.length ?? 0
      return (
        !/^spam alert\b/i.test(post.title) &&
        post.published <= now &&
        post.published > now - 24 * HOUR &&
        letters >= 6 &&
        (post.title.match(/[a-z]/gi)?.length ?? 0) >= letters * 0.7
      )
    })
    .sort((a, b) => b.post.published - a.post.published || a.post.url.localeCompare(b.post.url))
  const terms = points.map((p) => phrases(p.post.title))
  const df = new Map<string, number>()
  for (const labels of terms) for (const key of labels.keys()) df.set(key, (df.get(key) ?? 0) + 1)
  const titles = points.map((p) => new Set(words(p.post.title.toLowerCase())))
  const publishers = points.map((p) => publisher(p.post))
  const graph = cached ?? neighbors(points)
  const indexes = new Map(points.map((p, i) => [p, i]))
  const adjacent = points.map((p) => {
    const list: { index: number; similarity: number }[] = []
    for (const [other, similarity] of graph.get(p) ?? []) {
      const index = indexes.get(other)
      if (index !== undefined) list.push({ index, similarity })
    }
    return list.sort((a, b) => a.index - b.index)
  })

  const candidates = []
  for (let seed = 0; seed < points.length; seed++) {
    if (adjacent[seed].length < 2) continue
    const members = [seed]
    const owners = new Map([[publishers[seed], 1]])
    let cohesion = 0
    for (const { index } of adjacent[seed].sort((a, b) => b.similarity - a.similarity)) {
      const count = owners.get(publishers[index]) ?? 0
      if (count >= 2 || members.some((i) => similarTitle(titles[index], titles[i]))) continue
      const sims = members.map((i) => dot(points[index].vector, points[i].vector))
      if (Math.min(...sims) < 0.36 || sims.reduce((n, v) => n + v, 0) / sims.length < 0.495) continue
      cohesion += sims.reduce((n, v) => n + v, 0)
      members.push(index)
      owners.set(publishers[index], count + 1)
      if (members.length === 18) break
    }
    if (members.length < 3 || owners.size < 2) continue
    const strength = (cohesion * 2) / (members.length * (members.length - 1))
    const posts = members.map((i) => points[i].post).sort((a, b) => b.published - a.published)
    const name = groupName(members, terms, df)
    if (!name && strength < 0.63) continue
    const representative = members
      .map((i) => ({
        i,
        score: members.reduce((sum, j) => sum + dot(points[i].vector, points[j].vector), 0),
      }))
      .sort((a, b) => b.score - a.score)[0].i
    const label = conversationTitle(name, [
      points[representative].post.title,
      ...posts.map((p) => p.title),
    ])
    const { recent, previous, trend } = trendFor(
      posts.map((p) => p.published),
      now,
    )
    const breadth = new Set(posts.map((p) => p.source)).size
    const score =
      recent * 2 -
      (posts.length - owners.size) * 1.5 +
      Math.max(0, recent - previous) +
      owners.size +
      strength * 9 +
      breadth * 1.5 -
      ((now - posts[0].published) / HOUR) * 0.3
    candidates.push({ members, posts, score, label, trend, recent, previous, publishers: owners.size })
  }
  const taken = new Set<number>(),
    names = new Set<string>(),
    keys = new Set<string>()
  const found: Conversation[] = []
  for (const c of candidates.sort((a, b) => b.score - a.score)) {
    if (c.members.some((i) => taken.has(i)) || names.has(c.label.toLowerCase())) continue
    const previous = existing.find(
      (g) =>
        !keys.has(g.key) &&
        c.posts.filter((p) => g.stories.some((s) => s.url === p.url)).length >=
          Math.ceil(Math.min(g.stories.length, c.posts.length) * 0.5),
    )
    const key =
      previous?.key ??
      createHash('sha256')
        .update(
          c.posts
            .map((p) => p.url)
            .sort()
            .join('\n'),
        )
        .digest('hex')
        .slice(0, 16)
    const regions = new Map<number, number>()
    for (const post of c.posts) {
      const id = classify(post)
      regions.set(id, (regions.get(id) ?? 0) + 1)
    }
    const anchor = previous?.anchor ?? [...regions].sort((a, b) => b[1] - a[1])[0][0]
    found.push({
      key,
      name: c.label,
      anchor,
      trend: c.trend,
      recent: c.recent,
      previous: c.previous,
      publishers: c.publishers,
      first: c.posts.at(-1)!.published,
      stories: c.posts.map(({ tags, ...post }) => post),
    })
    c.members.forEach((i) => taken.add(i))
    names.add(c.label.toLowerCase())
    keys.add(key)
    if (found.length >= 24) break
  }
  return found
}
