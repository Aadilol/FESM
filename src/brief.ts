import { sections } from './communities.ts'
import { hour } from './history.ts'
import { publisher } from './origin.ts'
import type { Conversation, Snapshot, Story } from './topics.ts'

const skip = new Set(
  'the and for how with that this from why your what into are who its when where you will can just over new after more about using their they have has not but out all our now than was says said amid been against one show ask first his her without these most some which could would does should'.split(
    ' ',
  ),
)

// Quote contiguous headline fragments only. Never join words across punctuation.
function common(stories: Story[], exclude: Story[] = []) {
  const known = new Set(exclude.flatMap((s) => s.title.toLowerCase().match(/[\p{L}\d-]+/gu) ?? []))
  const phrases = new Map<string, { phrase: string; refs: Story[]; weight: number }>()
  for (const story of stories) {
    const words = story.title.match(/[\p{L}\d][\p{L}\d-]*/gu) ?? []
    words.forEach((_, i) => {
      for (let n = 1; n <= 3 && i + n <= words.length; n++) {
        const part = words.slice(i, i + n)
        const phrase = part.join(' '),
          key = phrase.toLowerCase()
        if (
          phrase.length < 4 ||
          !/[a-z]/i.test(key) ||
          part.some((w) => skip.has(w.toLowerCase())) ||
          !story.title.includes(phrase) ||
          (exclude.length > 0 && !part.some((w) => w.length >= 4 && !known.has(w.toLowerCase())))
        )
          continue
        const item = phrases.get(key) ?? { phrase, refs: [], weight: 0 }
        if (!item.refs.includes(story)) item.refs.push(story)
        item.weight = new Set(item.refs.map(publisher)).size * (1 + 0.45 * (n - 1))
        phrases.set(key, item)
      }
    })
  }
  return [...phrases.values()]
    .filter((p) => new Set(p.refs.map(publisher)).size >= 2)
    .sort((a, b) => b.weight - a.weight)[0]
}
export function analyze(group: Conversation, asOf: number) {
  const urls = new Set<string>(),
    titles = new Set<string>()
  const posts = group.stories
    .filter((p) => p.published <= asOf && p.published > asOf - 24 * hour)
    .sort((a, b) => a.published - b.published)
    .filter((p) => {
      const title = p.title.toLowerCase().replace(/[^\p{L}\d]/gu, '')
      if (urls.has(p.url) || titles.has(title)) return false
      urls.add(p.url)
      titles.add(title)
      return true
    })
    .reverse()
  if (posts.length < 2) return
  const recent = posts.filter((p) => p.published > asOf - 6 * hour)
  const prior = posts.filter((p) => p.published <= asOf - 6 * hour && p.published > asOf - 12 * hour)
  const older = posts.slice(recent.length)
  const feeds = [...new Set(posts.map((p) => p.source))]
  const joined = older.length ? recent.filter((p) => !older.some((s) => s.source === p.source)) : []
  const theme = common(posts)
  const shift = older.length ? common(recent, older) : undefined
  const angle = shift?.phrase === theme?.phrase ? undefined : shift
  const score =
    feeds.length * 6 +
    Math.min(5, new Set(posts.map(publisher)).size) +
    Math.min(3, recent.length) +
    Math.sign(recent.length - prior.length) +
    (theme ? 2 : 0)
  return { group, posts, feeds, theme, angle, recent, prior, joined, score }
}

export function digest(data: Snapshot, key?: string) {
  const all = data.discovery.groups.map((g) => analyze(g, data.asOf)).filter((x) => !!x)
  const queue: typeof all = []
  const rest = [...all]
  const mix = new Map(all.map((b) => [b, new Set(b.feeds.map((f) => sections[f]))]))
  while (queue.length < 10 && rest.length) {
    const rank = (b: (typeof all)[number]) =>
      b.score -
      queue.filter((q) => q.posts[0].source === b.posts[0].source).length * 3 -
      queue.filter((q) => [...mix.get(b)!].every((c) => mix.get(q)!.has(c))).length * 3 -
      (queue.some((q) => q.group.anchor === b.group.anchor) ? 5 : 0) -
      (queue.some((q) => q.theme && q.theme.phrase === b.theme?.phrase) ? 10 : 0)
    rest.sort((a, b) => rank(b) - rank(a))
    queue.push(rest.shift()!)
  }
  const requested = rest.find(item => item.group.key === key)
  if (requested) queue[queue.length - 1] = requested
  return queue
}
