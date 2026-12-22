import { useState } from 'react'
import { Activity, ArrowUpRight, ChevronRight, Search, TrendingUp, TrendingDown, X } from 'lucide-react'
import { siArxiv, siDevdotto, siGithub, siNasa } from 'simple-icons'
import { topics, type Platform, type Cluster, type Snapshot, type Story } from './topics.ts'
import { ageText, offline, useAge } from './pulse.ts'

const icons = { GitHub: siGithub, DEV: siDevdotto, NASA: siNasa, arXiv: siArxiv }
function Source({ source }: { source: Platform }) {
  return (
    <span className="source">
      {source === 'Hacker News' ? (
        <b className="hn" aria-hidden>
          Y
        </b>
      ) : (
        source in icons && (
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill={source === 'arXiv' ? '#ff8070' : source === 'NASA' ? '#79b7ff' : 'white'}
            aria-hidden
          >
            <path d={icons[source as keyof typeof icons].path} />
          </svg>
        )
      )}
      {source}
    </span>
  )
}
function Close({ close, label }: { close: () => void; label: string }) {
  return (
    <button className="icon" aria-label={'Close ' + label} onClick={close}>
      <X />
    </button>
  )
}
function Graph({ item }: { item: Cluster }) {
  const max = Math.max(1, ...item.history)
  const points = item.history.map((v, i) => [(i * 84) / 23, 24 - (v / max) * 21].join(',')).join(' ')
  return (
    <svg
      className="spark"
      width="84"
      height="26"
      viewBox="0 0 84 26"
      role="img"
      aria-label="Posts per hour over the last 24 hours"
    >
      <defs>
        <linearGradient id={'blue' + item.id} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#348cff" stopOpacity=".48" />
          <stop offset="1" stopColor="#348cff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={'0,26 ' + points + ' 84,26'} fill={'url(#blue' + item.id + ')'} />
      <polyline points={points} stroke="#529bff" strokeWidth="1.6" strokeLinejoin="round" fill="none" />
    </svg>
  )
}
function Change({ item }: { item: Cluster }) {
  const n = item.change
  if (n === null || n === 0 || item.history[22] < 3)
    return (
      <span className="growth" title="Unique posts captured over seven days">
        <Activity size={14} />
        {item.count} {item.count === 1 ? 'post' : 'posts'}
      </span>
    )
  return (
    <span
      className={'growth' + (n < 0 ? ' down' : '')}
      title="Last hour compared with the previous hour"
    >
      {n > 0 ? <TrendingUp size={15} /> : <TrendingDown size={15} />}
      {n > 0 ? '+' : ''}
      {n}%
    </span>
  )
}

export function Card({
  item,
  slot,
  second,
  pick,
  hold,
}: {
  item: Cluster
  slot: number
  second: number
  pick: (url: string) => void
  hold: (v: boolean) => void
}) {
  const ageText = useAge()
  const story = item.stories[Math.floor((second + slot * 4) / 22) % Math.min(6, item.stories.length)]
  const [held, setHeld] = useState<Story>()
  const shown = item.stories.find((s) => s.url === held?.url) ?? story
  const lock = () => {
    setHeld(story)
    hold(true)
  }
  const unlock = () => {
    setHeld(undefined)
    hold(false)
  }
  return (
    <button
      title={topics[item.id].name + ' · ' + item.count + ' posts in 7 days'}
      data-slot={slot}
      className={'floating glass card' + slot}
      onClick={() => pick(shown.url)}
      onPointerEnter={lock}
      onPointerLeave={unlock}
      onFocus={lock}
      onBlur={unlock}
    >
      <span className="cardtop">
        <Source source={shown.source} />
        <time title={new Date(shown.published).toLocaleString()}>{ageText(shown.published)}</time>
      </span>
      <span key={shown.url} className="headline">
        {shown.title}
      </span>
      <span className="cardbottom">
        <Change item={item} />
        <Graph item={item} />
      </span>
    </button>
  )
}

export function StoryLinks({ list }: { list: Story[] }) {
  const ageText = useAge()
  return (
    <>
      {list.map((s) => (
        <article key={s.url}>
          <a href={s.url} target="_blank" rel="noopener noreferrer">
            <div className="row">
              <Source source={s.source} />
              <time title={new Date(s.published).toLocaleString()}>{ageText(s.published)}</time>
            </div>
            <span>
              {s.title} <ArrowUpRight size={14} />
            </span>
          </a>
          {s.discussion && s.discussion !== s.url && (
            <a className="discussion" target="_blank" rel="noopener noreferrer" href={s.discussion}>
              HN discussion ↗
            </a>
          )}
        </article>
      ))}
    </>
  )
}

export function Details({
  item,
  pick,
  featured,
  clusters,
}: {
  item: Cluster
  pick: (n: number) => void
  featured?: string
  clusters: Cluster[]
}) {
  const [source, setSource] = useState('All')
  const topic = topics[item.id]
  const filter = item.sources.some((name) => name === source) ? source : 'All'
  const list = item.stories
    .filter((s) => filter === 'All' || s.source === filter)
    .sort((a, b) => Number(b.url === featured) - Number(a.url === featured))
  const related = clusters
    .filter((t) => t.count && t.id !== item.id && topics[t.id].category === topic.category)
    .sort((a, b) => b.score - a.score)
  return (
    <aside className="glass details" aria-label="Topic details">
      <div className="row detail-head">
        <span className="tag">
          <i />
          {topic.category}
        </span>
        <Close label="topic" close={() => pick(-1)} />
      </div>
      <h2>{topic.name}</h2>
      <div className="metrics">
        <strong>{item.count}</strong>posts · 7 days{' '}
        {item.history[22] >= 3 && item.change !== null && item.change !== 0 && <Change item={item} />}
      </div>
      <div className="hourly">
        <Graph item={item} />
        <span>
          <strong>{item.history[23]} last 60m</strong> · {item.history[22]} prior 60m
        </span>
      </div>
      {related.length > 0 && (
        <div className="related">
          <span className="micro">Related topics</span>
          {related.slice(0, 3).map((t) => (
            <button key={t.id} onClick={() => pick(t.id)}>
              {topics[t.id].name}
              <ChevronRight size={13} />
            </button>
          ))}
        </div>
      )}
      <div className="stories">
        <div className="row">
          <span className="micro">Recent posts</span>
          {item.sources.length > 1 && (
            <select
              aria-label="Filter sources"
              value={filter}
              onChange={(e) => setSource(e.target.value)}
            >
              <option value="All">All sources</option>
              {item.sources.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          )}
        </div>
        <StoryLinks list={list} />
        {!list.length && <p>No current posts for this selection.</p>}
      </div>
    </aside>
  )
}

export function Directory({
  pick,
  clusters,
  close,
}: {
  pick: (id: number, url?: string) => void
  clusters: Cluster[]
  close: () => void
}) {
  const [query, setQuery] = useState('')
  const normalized = query.trim().toLowerCase()
  const matches = (s: string) => s.toLowerCase().includes(normalized)
  const list = clusters
    .filter((c) => c.count)
    .map((c) => ({ ...c, ...topics[c.id] }))
    .filter((t) => [t.name, t.category, ...t.sources, ...t.stories.map((s) => s.title)].some(matches))
    .sort((a, b) => b.score - a.score)
  return (
    <section className="directory glass">
      <div className="row">
        <h2>Trending topics</h2>
        <Close label="topics" close={close} />
      </div>
      <label className="search">
        <Search size={17} />
        <input
          autoFocus
          placeholder="Search topics, sources or headlines"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      <div className="results">
        {list.map((t) => (
          <button
            className="result"
            key={t.id}
            onClick={() =>
              pick(t.id, normalized && t.stories.find((s) => matches(s.source) || matches(s.title))?.url)
            }
          >
            <span>
              {t.name}
              <small>
                {t.history[23]} in the last hour · {t.sources.length}{' '}
                {t.sources.length === 1 ? 'source' : 'sources'}
              </small>
            </span>
            <Change item={t} />
            <ChevronRight size={16} />
          </button>
        ))}
        {!list.length && (
          <p>
            {clusters.some((c) => c.count)
              ? 'No matching topics. Try another search.'
              : 'No current posts.'}
          </p>
        )}
      </div>
    </section>
  )
}

export function Pulse({ clusters }: { clusters: Cluster[] }) {
  const hours = Array.from({ length: 24 }, (_, i) => clusters.reduce((sum, c) => sum + c.history[i], 0))
  const total = hours.reduce((sum, n) => sum + n, 0)
  const max = Math.max(...hours, 1)
  return (
    <div className="pulse">
      <div className="micro">
        <Activity size={15} />
        Internet pulse
      </div>
      <div className="rate">
        <strong>{total.toLocaleString('en-US')}</strong>
        <span>posts / 24h</span>
        <div className="bars" aria-hidden>
          {hours.map((v, i) => (
            <i key={i} style={{ transform: 'scaleY(' + Math.max(0.04, v / max) + ')' }} />
          ))}
        </div>
      </div>
    </div>
  )
}

export function Feeds({
  data,
  close,
  error,
  refresh,
}: {
  data: Snapshot
  close: () => void
  error: boolean
  refresh: () => void
}) {
  return (
    <section className="glass popover feeds">
      <div className="row">
        <h3>Data sources</h3>
        <Close label="sources" close={close} />
      </div>
      <p>
        {offline
          ? 'Saved snapshot'
          : error
            ? 'Server unavailable. Showing the last available data.'
            : 'Feeds refresh while the globe is running.'}{' '}
        {data.asOf > 0 && new Date(data.asOf).toLocaleString()}
      </p>
      {data.feeds.map((f) => (
        <div key={f.name} className="feed">
          <div className="row">
            <Source source={f.name} />
            <span>{f.count} items</span>
          </div>
          <small>
            {f.lastSuccess
              ? 'Fetched ' + ageText(f.lastSuccess, data.asOf)
              : f.error
                ? 'No stored items'
                : 'Connecting…'}
            {f.error && <b> · {f.error}</b>}
          </small>
        </div>
      ))}
      <p>
        Up to seven days of posts before duplicate removal. Coverage varies across feeds. Percentages
        compare posts in the last 60 minutes with the preceding 60 minutes.
      </p>
      {error && !offline && (
        <button className="retry" onClick={refresh}>
          Retry connection
        </button>
      )}
    </section>
  )
}
