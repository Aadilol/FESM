import { Button, Chip } from './UI.tsx'
import { useMemo, useRef, useState } from 'react'
import { firstSignal, type Signal } from './emerging.ts'
import { type Moment } from './history.ts'
import { topics, type Conversation, type Snapshot } from './topics.ts'
import { stamp } from './TimeMachine.tsx'
import { publisher } from './origin.ts'
import './emerging.css'

type Props = {
  data: Snapshot
  frames: Moment[]
  signals: Signal[]
  live: boolean
  brief: (g: Conversation) => void
  explore: (g: Conversation) => void
  trace: (g: Conversation) => void
  rewind: (t: number) => void
}
export function Emerging({ data, frames, signals, live, brief, explore, trace, rewind }: Props) {
  const [multi, setMulti] = useState(false)
  const [filter, choose] = useState('All')
  const [key, select] = useState('')
  const detail = useRef<HTMLElement>(null)
  const visible = signals.filter(
    (s) =>
      (!multi || s.feeds > 1) &&
      (filter === 'All' || (filter === 'Early signal' ? !s.strong : s.strong)),
  )
  const signal = visible.find((s) => s.group.key === key) ?? visible[0]
  const first = useMemo(
    () => signal && firstSignal(signal, frames, data.asOf, multi),
    [signal, frames, data.asOf, filter, multi],
  )
  const eligible = signals.filter((s) => !multi || s.feeds > 1)
  const count = eligible.filter((s) => s.strong).length
  const d = data.discovery
  return (
    <section className="emerging" aria-label="Emerging topics">
      <div className="radar">
        <div className="scan-head">
          <h1>Emerging topics</h1>
          <span>
            {live ? 'Latest scan' : 'Replay · ' + stamp.format(data.asOf) + ' · Scan'} ·{' '}
            {stamp.format(d.asOf || data.asOf)} · {d.scanned.toLocaleString()} posts sampled
          </span>
        </div>
        <div className="scan-filters">
          {['All', 'Strong signal', 'Early signal'].map((f, i) => (
            <Chip key={f} onClick={() => choose(f)} aria-pressed={filter === f}>
              {f} {[eligible.length, count, eligible.length - count][i]}
            </Chip>
          ))}
          <Chip aria-pressed={multi} onClick={() => setMulti(!multi)}>
            Multiple feeds only
          </Chip>
        </div>
        <p className="scan-note">
          Early signals are gaining posts. Strong signals have at least three recent posts across
          multiple feeds and enough history to compare.
        </p>
        <div className="scan-body">
          <div className="signals">
            {visible.map((s) => (
              <button
                key={s.group.key}
                aria-pressed={signal === s}
                onClick={() => {
                  select(s.group.key)
                  if ((innerWidth <= 800 || (innerWidth <= 1024 && innerHeight <= 500))) detail.current?.scrollIntoView({ block: 'start' })
                }}
              >
                <div>
                  <span className={s.strong ? 'marked' : ''}>
                    {s.strong ? 'Strong signal' : 'Early signal'} · {topics[s.group.anchor].name}
                  </span>
                  <strong>{s.group.name}</strong>
                </div>
                <span className="spark" aria-hidden="true">
                  {s.bins.map((n, i) => (
                    <div key={i}>
                      {Array.from({ length: Math.min(5, n) }, (_, j) => (
                        <b key={j} />
                      ))}
                    </div>
                  ))}
                </span>
                <span>{s.recent} posts in 2h</span>
              </button>
            ))}
          </div>
          {signal ? (
            <article ref={detail} className="signal-detail">
              <div className="scan-label">
                {signal.strong ? 'Strong signal' : 'Early signal'} ·{' '}
                {signal.feeds === 1 ? 'Single feed' : 'On multiple feeds'}
              </div>
              <h2>{signal.group.name}</h2>
              <p>
                {signal.recent} posts in the last two hours, {signal.previous || 'none'} in the previous
                two. Seen on {signal.feeds === 1 ? 'one feed' : signal.feeds + ' feeds'}.
              </p>
              <div className="readings">
                {[
                  [signal.recent, 'Last 2h'],
                  [signal.previous, 'Prior 2h'],
                  [signal.publishers, 'Publishers'],
                  [signal.feeds, 'Feeds'],
                ].map(([v, k]) => (
                  <div key={k}>
                    <strong>{v}</strong>
                    {k}
                  </div>
                ))}
              </div>
              <div className="scan-plot" aria-label="Matching posts per two hours">
                {signal.bins.map((n, i) => (
                  <div
                    key={i}
                    title={
                      stamp.format(d.asOf - (12 - i) * 7200000) +
                      ' · ' +
                      (signal.volume[i] || n ? n + ' matches' : 'No sampled posts')
                    }
                  >
                    <span>{n || ''}</span>
                    {Array.from({ length: Math.min(7, n) }, (_, j) => (
                      <b key={j} />
                    ))}
                  </div>
                ))}
              </div>
              <div className="scan-scale">
                <span>24h ago</span>
                <span>2h intervals</span>
                <span>Scan time</span>
              </div>

              <div className="scan-actions">
                <Button level="primary" onClick={() => brief(signal.group)}>
                  Read brief →
                </Button>
                <Button level="secondary" onClick={() => explore(signal.group)}>
                  On globe →
                </Button>
                <Button level="secondary" onClick={() => trace(signal.group)}>
                  Trace origin →
                </Button>
                {first && (
                  <button
                    title={'First qualifying snapshot in this range · ' + first.frame.kind}
                    onClick={() => {
                      select(first.group.key)
                      rewind(first.frame.asOf)
                    }}
                  >
                    First in range → {stamp.format(first.frame.asOf)}
                  </button>
                )}
              </div>
              <div className="scan-label">Recent evidence</div>
              {signal.posts.map((p) => (
                <a key={p.url} href={p.url} target="_blank" rel="noreferrer">
                  <span>
                    {p.source} · {publisher(p)} · {stamp.format(p.published)}
                  </span>
                  <strong>{p.title} ↗</strong>
                </a>
              ))}
              <details>
                <summary>Detection method</summary>
                <p>
                  Baseline per two hours: {signal.baseline?.toFixed(1) ?? 'too little history'}. Early
                  signals need two distinct publishers and more posts in the last two hours than in the
                  prior two. With history, volume must reach twice the higher of the prior average and
                  the rate adjusted for sampled traffic. Strong signals require three posts, two
                  publishers, two feeds, and at least three earlier intervals with data. Publisher
                  identifiers approximate distinct outlets or accounts.
                </p>
                <p>
                  {signal.group.background
                    ? 'The baseline includes similar posts outside the displayed group.'
                    : 'This archived estimate uses only the posts in the saved group.'}{' '}
                  The chart shows the last 24 hours. The first qualifying snapshot may be later than the
                  first post. Coverage varies by feed.
                </p>
              </details>
            </article>
          ) : (
            <div className="no-signal">
              <h2>
                {signals.length
                  ? 'No topics match this filter'
                  : !d.asOf
                    ? 'Waiting for discovery'
                    : d.state === 'delayed'
                      ? 'Discovery delayed'
                      : 'No emerging topics at this time'}
              </h2>
              <p>
                {signals.length
                  ? 'Choose All and turn off Multiple feeds only.'
                  : 'Try another moment on the timeline. A signal needs accelerating activity from at least two publishers.'}
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
