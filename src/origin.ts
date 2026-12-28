import { trackConversation, type Moment } from './history.ts'
import type { Conversation, Snapshot, Story } from './topics.ts'

function canonical(url: string) {
  return url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')
}
export function publisher(post: Pick<Story, 'url'>) {
  const url = new URL(post.url)
  const domain = url.hostname.replace(/^www\./, '')
  return ['dev.to', 'github.com', 'medium.com'].includes(domain)
    ? domain + '/' + (url.pathname.split('/')[1] ?? '')
    : domain
}

// Ranking collapses syndicated links. Preserve the feed-specific evidence separately.
export function sharedPosts(posts: Story[], groups: Conversation[]) {
  const known = new Set(groups.flatMap((g) => g.stories.map((s) => canonical(s.url))))
  const matches = posts.filter((p) => known.has(canonical(p.url)))
  const sources = new Map<string, Set<string>>()
  for (const p of matches) {
    const key = canonical(p.url)
    if (!sources.has(key)) sources.set(key, new Set())
    sources.get(key)!.add(p.source)
  }
  return matches
    .filter((p) => sources.get(canonical(p.url))!.size > 1)
    .map(({ source, title, url, published, discussion }) => ({
      source,
      title,
      url,
      published,
      discussion,
    }))
}

export function traceOrigin(target: Conversation, frames: Moment[], snapshot: Snapshot) {
  const cutoff = snapshot.asOf
  const past = frames.filter((f) => f.asOf <= cutoff)
  const groups = trackConversation(past, target)
  const events = new Map<
    string,
    { post: Story; seen?: number; kind?: Moment['kind']; match?: Conversation }
  >()
  function add(group: Conversation, s: Snapshot, frame?: Moment) {
    const urls = new Set(group.stories.map((p) => canonical(p.url)))
    for (const post of [...group.stories, ...(s.shared ?? [])]) {
      const url = canonical(post.url)
      if (!urls.has(url) || post.published > s.asOf || post.published > cutoff) continue
      const id = post.source + '|' + (post.discussion ?? url)
      if (!events.has(id)) events.set(id, { post, seen: frame?.asOf, kind: frame?.kind, match: group })
    }
  }
  past.forEach((f, i) => {
    if (groups[i]) add(groups[i]!, f, f)
  })
  add(target, snapshot)
  const sorted = [...events.values()].sort(
    (a, b) =>
      a.post.published - b.post.published ||
      a.post.url.localeCompare(b.post.url) ||
      a.post.source.localeCompare(b.post.source),
  )
  const feeds = new Map<string, number>()
  return sorted.map((event, index) => {
    const { post } = event
    const firstFeed = !feeds.has(post.source) || feeds.get(post.source) === post.published
    if (firstFeed) feeds.set(post.source, post.published)
    const linked = sorted.findIndex(
      (other) => other.post.source !== post.source && canonical(other.post.url) === canonical(post.url),
    )
    return {
      ...event,
      index,
      firstFeed,
      linked,
      publisher: publisher(post),
      elapsed: post.published - sorted[0].post.published,
    }
  })
}
export function elapsed(ms: number) {
  const minutes = Math.floor(ms / 60000)
  if (!minutes) return ms ? ' <1m' : '0m'
  return [Math.floor(minutes / 1440) + 'd', (Math.floor(minutes / 60) % 24) + 'h', (minutes % 60) + 'm']
    .filter((s) => s[0] !== '0')
    .join(' ')
}
