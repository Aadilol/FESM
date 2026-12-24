import { sections } from './communities.ts'
import { useEffect, useRef, useState } from 'react'
import { cleanHeadline, headlineQuality, headlineTerms, sameHeadline } from './headline.ts'
import { aroundTheWeb } from './topics.ts'
import { ageText } from './pulse.ts'
import type { Story, Cluster } from './topics.ts'
export type Entry = { post: Story; item: Cluster; image?: string }
export function candidates(items: Cluster[], media: Record<string, string>) {
  return items.flatMap((item) =>
    item.stories
      .map((post) => {
        let image = media[post.url]
        const video = post.url.match(
          /^https?:\/\/(?:www\.)?(?:youtube\.com\/watch\?v=|youtu\.be\/)([\w-]{11})/,
        )
        if (video) image = 'https://i.ytimg.com/vi/' + video[1] + '/hqdefault.jpg'
        if (post.source === 'GitHub' && post.url.startsWith('https://github.com/'))
          image = 'https://opengraph.githubassets.com/fesm/' + post.url.slice(19)
        return { post, item, image }
      }),
  )
}
export function choose(pool: Entry[], page: number, num: number, asOf: number) {
  const candidates = pool.flatMap(entry => {
    const title = cleanHeadline(entry.post)
    const quality = headlineQuality(entry.post, title)
    if (quality <= .2) return []
    const age = Math.max(0, asOf - entry.post.published) / 3600000
    const topic = entry.item
    const freshness = 1 / (1 + age / 30)
    const activity = 1 + Math.log1p(topic.history[23]) * .16
    const words = headlineTerms(title)
    const priority = quality * freshness * activity * (entry.image ? 1.35 : 1) *
      (topic.id === aroundTheWeb ? .55 : 1)
    return [{ entry, words, priority }]
  })
  const selected: typeof candidates = []

  for (let i = 0; i < num; i++) {
    const ranked = candidates.flatMap(candidate => {
      const { entry } = candidate
      const sameTopic = selected.filter(item => item.entry.item.id === entry.item.id).length
      if (sameTopic && entry.item.id === aroundTheWeb) return []
      if (selected.some(item => item.entry.post.url === entry.post.url || sameHeadline(item.words, candidate.words))) return []
      const sameFeed = selected.filter(item => item.entry.post.source === entry.post.source).length
      const sameCommunity = selected.filter(item => sections[item.entry.post.source] === sections[entry.post.source]).length
      const value = candidate.priority * .38 ** sameTopic * .4 ** sameFeed * .72 ** sameCommunity
      return [{ candidate, value }]
    }).sort((a, b) => b.value - a.value)
    if (!ranked.length) break
    // Rotate among similarly useful stories without cycling through the long tail.
    const alternatives = ranked.filter(item => item.value >= ranked[0].value * .8).slice(0, 4)
    selected.push(alternatives[page % alternatives.length].candidate)
  }
  return selected.map(item => item.entry)
}
export function Media({ url, fail }: { url: string; fail: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [ready, loaded] = useState(false)
  useEffect(() => {
    const img = new Image()
    let timer = 0
    img.referrerPolicy = 'no-referrer'
    img.onerror = fail
    img.onload = () => {
      const canvas = ref.current
      if (!canvas) return
      loaded(true)
      const sizes = matchMedia('(prefers-reduced-motion: reduce)').matches ? [640] : [16, 48, 128, 640]
      function paint() {
        if (!canvas) return
        canvas.width = sizes.shift()!
        canvas.height = Math.round((canvas.width * canvas.clientHeight) / (canvas.clientWidth || 1))
        const scale = Math.max(canvas.width / img.width, canvas.height / img.height)
        canvas
          .getContext('2d')!
          .drawImage(
            img,
            (canvas.width - img.width * scale) / 2,
            (canvas.height - img.height * scale) / 2,
            img.width * scale,
            img.height * scale,
          )
        if (sizes.length) timer = window.setTimeout(paint, 55)
      }
      paint()
    }
    img.src = url
    return () => {
      img.onload = null
      img.onerror = null
      clearTimeout(timer)
    }
  }, [url])
  return <canvas ref={ref} className={ready ? 'media' : 'media pending'} />
}
export function Card({
  entry,
  now,
  pick,
  fail,
  trace,
  selected = false,
}: {
  entry: Entry
  now: number
  pick?: () => void
  fail: (url: string) => void
  trace?: () => void
  selected?: boolean
}) {
  const { post, image } = entry
  const title = cleanHeadline(post) || post.title
  const [broken, setBroken] = useState(false)
  const photo = image && !broken
  const Cover = pick ? 'button' : 'div'
  return (
    <article
      tabIndex={0}
      className={'card ' + (photo ? 'photo' : 'type') + (selected ? ' selected' : '')}
    >
      {photo && (
        <Cover className="cover" aria-label={pick ? 'Explore ' + title : undefined} onClick={pick}>
          <Media
            url={image!}
            fail={() => {
              setBroken(true)
              fail(image!)
            }}
          />
        </Cover>
      )}
      <div className="copy">
        <div className="meta">
          <b>{post.source === 'Hacker News' ? 'Y' : post.source[0]}</b>
          {post.source} · {ageText(post.published, now)}
        </div>
        <a href={post.url} target="_blank" rel="noreferrer" title={post.title}>
          {title.replace(/^APOD: \d{4} \w+ \d+ [–-] /, '')}
        </a>
      </div>
      {(pick || trace) && <div className="stats">
        {pick && <button onClick={pick}>Explore →</button>}
        {trace && <button onClick={trace}>Trace origin →</button>}
      </div>}
    </article>
  )
}
