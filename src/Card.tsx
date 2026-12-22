import { sections } from './communities.ts'
import { useEffect, useRef, useState } from 'react'
import { ageText } from './pulse.ts'
import type { Story, Cluster } from './topics.ts'
export type Entry = { post: Story; item: Cluster; image?: string }
export function candidates(items: Cluster[], media: Record<string, string>) {
  return items.flatMap((item) =>
    item.stories
      .filter(
        (s) =>
          s.title.match(/[a-z]/gi)?.length &&
          !/free download|coupon code|betting|casino|buy now|rice cooker|payday loan|promo code/i.test(
            s.title,
          ),
      )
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
export function choose(pool: Entry[], page: number, num: number) {
  const selected: Entry[] = []
  for (let i = 0; i < num; i++) {
    const remaining = pool.filter((e) => !selected.some((a) => a.post.url === e.post.url))
    const distinct = remaining.filter((e) => !selected.some((a) => a.item.id === e.item.id))
    const available = distinct.length ? distinct : remaining
    const score = (e: Entry) => {
      const c = e.item
      return (
        (1 + Math.log1p(c.history[23] + Math.max(0, c.history[23] - c.history[22]))) *
        (selected.some((a) => a.post.source === e.post.source) ? 0.09 : 1) *
        Math.pow(
          0.35,
          selected.filter((a) => sections[a.post.source] === sections[e.post.source]).length,
        ) *
        (selected.some((a) => a.item === c) ? 0.05 : 1) *
        (e.image ? 2 : 1)
      )
    }
    const photos = available.filter((e) => e.image)
    const ranked = (i < 3 && photos.length ? photos : available).sort((a, b) => score(b) - score(a))
    if (!ranked.length) break
    const best = ranked[0]
    const alternatives = ranked.filter(
      (e) =>
        e.post.source === best.post.source &&
        !!e.image === !!best.image &&
        score(e) >= score(best) * 0.45,
    )
    selected.push(alternatives[page % alternatives.length])
  }
  return selected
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
  const { post, item, image } = entry
  const [broken, setBroken] = useState(false)
  const photo = image && !broken
  return (
    <article
      tabIndex={0}
      className={'card ' + (photo ? 'photo' : 'type') + (selected ? ' selected' : '')}
    >
      {photo && (
        <button className="cover" aria-label={'Explore ' + post.title} onClick={pick}>
          <Media
            url={image!}
            fail={() => {
              setBroken(true)
              fail(image!)
            }}
          />
        </button>
      )}
      <div className="copy">
        <div className="meta">
          <b>{post.source === 'Hacker News' ? 'Y' : post.source[0]}</b>
          {post.source} · {ageText(post.published, now)}
        </div>
        <a href={post.url} target="_blank" rel="noreferrer" title={post.title}>
          {post.title.replace(/^APOD: \d{4} \w+ \d+ [–-] /, '')}
        </a>
      </div>
      <div className="stats">
        {pick && <button onClick={pick}>Explore →</button>}
        {trace && <button onClick={trace}>Trace origin →</button>} {item.count} posts · 7d{' '}
        {item.change !== null && (
          <span>
            {item.change > 0 && <i>▲</i>}
            {item.change}%
          </span>
        )}
      </div>
    </article>
  )
}
