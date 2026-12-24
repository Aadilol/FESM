import { useModalFocus } from './accessibility.ts'
import { Share } from './Share.tsx'
import { Help, Button, Disclosure } from './UI.tsx'
import { Narrative } from './Narrative.tsx'
import { useEffect, useMemo, useRef, useState } from 'react'
import { type Moment } from './history.ts'
import { elapsed, traceOrigin } from './origin.ts'
import { topics, type Snapshot, type Conversation } from './topics.ts'
import { stamp } from './TimeMachine.tsx'
import { IntelligenceTabs, type IntelligenceView } from './Intelligence.tsx'
import './origin.css'

export type Session = {
  snapshot: Snapshot
  frames: Moment[]
  initial?: Conversation
  topic: number
  replay: boolean
}
type Props = { session: Session; close: () => void; locate: (group: Conversation, t?: number) => void }

export function TraceOrigin({ session, close, locate }: Props) {
  const dialog = useRef<HTMLElement>(null)
  const { snapshot, frames, initial, topic, replay } = session
  const groups = useMemo(() => {
    function rank(g: Conversation) {
      return (
        Number(g.anchor === topic) * 1000 +
        new Set(g.stories.map((s) => s.source)).size * 40 +
        g.stories.length
      )
    }
    return [...snapshot.discovery.groups].sort((a, b) => rank(b) - rank(a))
  }, [snapshot, topic])
  const [key, choose] = useState(initial?.key ?? groups[0]?.key)
  const group = groups.find((g) => g.key === key)
  useModalFocus(dialog, true, '.trace-close')
  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || dialog.current?.querySelector(':popover-open')) return
      const open = dialog.current?.querySelector('details[open]')
      if (open) open.removeAttribute('open')
      else close()
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [close])
  useEffect(() => {
    if (group)
      history.replaceState(history.state, '', '#trace=' + encodeURIComponent(group.key) + '&at=' + snapshot.asOf)
  }, [group])
  return (
    <section
      tabIndex={-1}
      className="origin"
      ref={dialog}
      role="dialog" aria-modal="true" aria-label="Trace origin"

      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="origin-inner">
        <div className="origin-top">
          <strong>
            <b /> Story intelligence
          </strong>
          <span>
            {replay ? 'Replay' : 'As of'} · {stamp.format(snapshot.asOf)}
          </span>
          {group && <Share title={group.name} trace={group.key} />}
          <Help view="Trace" />
          <button className="trace-close" onClick={close}>Close ×</button>
        </div>
        {group ? (
          <>
            <label className="origin-picker">
              Conversation
              <select value={key} aria-label="Conversation" onChange={(e) => choose(e.target.value)}>
                {groups.map((g) => (
                  <option key={g.key} value={g.key}>
                    {g.name} · {topics[g.anchor].name}
                  </option>
                ))}
              </select>
            </label>
            <Trail key={key} group={group} frames={frames} snapshot={snapshot} locate={locate} />
          </>
        ) : (
          <div className="origin-empty">
            <h2>No conversations at this time</h2>
            <p>
              Try another point on the timeline. FESM needs three related posts from at least two
              publishers to identify a conversation.
            </p>
          </div>
        )}
      </div>
    </section>
  )
}

function count(n: number, label: string) {
  return n + ' ' + label + (n === 1 ? '' : 's')
}
function Trail({
  group,
  frames,
  snapshot,
  locate,
}: {
  group: Conversation
  frames: Moment[]
  snapshot: Snapshot
  locate: Props['locate']
}) {
  const [view, change] = useState<IntelligenceView>('Spread')
  const events = useMemo(() => traceOrigin(group, frames, snapshot), [group, frames, snapshot])
  const [index, set] = useState(0),
    [playing, play] = useState(false)
  const [limit, setLimit] = useState(events.length)
  const [hot, highlight] = useState(-1)
  const [width, resize] = useState(640)
  const drag = useRef<number | null>(null)
  const chart = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const node = chart.current
    if (!node) return
    const observer = new ResizeObserver(([e]) => resize(e.contentRect.width))
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    if (!playing) return
    if (index >= events.length - 1) {
      play(false)
      return
    }
    const timer = setTimeout(() => {
      set(index + 1)
      setLimit(index + 2)
    }, 1400)
    return () => clearTimeout(timer)
  }, [playing, index, events])

  if (!events.length) return <p>No dated matches in this sample.</p>
  const selected = events[index],
    post = selected.post
  const feeds = [...new Set(events.map((e) => e.post.source))]
  const span = events.at(-1)!.elapsed
  const cols = Math.max(1, Math.floor((width - 40) / 40))
  function jump(i: number) {
    play(false)
    set(i)
    setLimit(events.length)
  }
  function scrub(clientX: number) {
    const fraction =
      (clientX - chart.current!.getBoundingClientRect().left - 20) / Math.max(1, width - 40)
    const nearest = events.reduce((best, e) =>
      Math.abs(e.elapsed - fraction * span) < Math.abs(best.elapsed - fraction * span) ? e : best,
    )
    play(false)
    set(nearest.index)
    setLimit(nearest.index + 1)
  }
  function toggle() {
    if (playing) {
      play(false)
      return
    }
    const i = limit === events.length ? 0 : index
    set(i)
    setLimit(i + 1)
    play(true)
  }
  const partial = view === 'Spread' ? events.slice(0, limit) : events
  const gaps = frames.some((f, i) => i > 0 && f.asOf - frames[i - 1].asOf > 31 * 60000)
  return (
    <>
      <div className="origin-summary">
        <h2>{group.name}</h2>
        <span>
          {count(partial.length, 'post')} ·{' '}
          {count(new Set(partial.map((e) => e.publisher)).size, 'publisher')} ·{' '}
          {count(new Set(partial.map((e) => e.post.source)).size, 'feed')} ·{' '}
          {elapsed(partial.at(-1)!.elapsed)}
        </span>
      </div>
      <IntelligenceTabs view={view} change={value => {play(false); change(value)}}/>
      {view === 'Overview' && <div className="intelligence-copy">
        <h3>Earliest post in this sample</h3>
        <a href={events[0].post.url} target="_blank" rel="noreferrer">{events[0].post.title} ↗</a>
        <p>{events[0].post.source} · {stamp.format(events[0].post.published)}</p>
        <Button onClick={() => {jump(0); change('Spread')}}>Trace origin</Button>
        <Button level="tertiary" onClick={() => locate(group)}>View on globe →</Button>
      </div>}
      {view === 'Timeline' && <div className="intelligence-copy">
        {events.map(e => <button className="trace-entry" key={e.index} onClick={() => { jump(e.index); change('Spread') }}>
          <small>{stamp.format(e.post.published)} · {e.post.source}</small>
          <strong>{e.post.title}</strong>
        </button>)}
      </div>}
      {view === 'Coverage' && <div className="intelligence-copy">
        {feeds.map(feed => <details key={feed}>
          <summary>{feed} · {events.filter(e => e.post.source === feed).length}</summary>
          {events.filter(e => e.post.source === feed).map(e => <p key={e.index}><a href={e.post.url} target="_blank" rel="noreferrer">{e.post.title} ↗</a></p>)}
        </details>)}
      </div>}
      {view === 'Perspectives' && <Narrative posts={events.map(e => e.post)} asOf={snapshot.asOf} expanded/>}
      <div hidden={view !== 'Spread'}>
      <p className="prose">Follow the first observed post on each feed and see how coverage spread.</p>
      <div className="origin-plot">
        <div className="origin-axis">
          {[0, 1, 2, 3, 4].map((i) => (
            <span key={i}>
              {new Date(events[0].post.published + (span * i) / 4).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
                hourCycle: 'h23',
              })}
            </span>
          ))}
        </div>
        <div
          ref={chart}
          className="origin-lanes"
          onPointerDown={(e) => {
            drag.current = e.clientX
            if (!(e.target as HTMLElement).closest('button')) {
              e.currentTarget.setPointerCapture(e.pointerId)
              scrub(e.clientX)
            }
          }}
          onPointerMove={(e) => {
            if (
              e.buttons &&
              drag.current !== null &&
              Math.abs(e.clientX - drag.current) > 3 &&
              !e.currentTarget.hasPointerCapture(e.pointerId)
            )
              e.currentTarget.setPointerCapture(e.pointerId)
            if (e.currentTarget.hasPointerCapture(e.pointerId)) scrub(e.clientX)
          }}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
        >
          <div
            className="needle"
            style={{
              left: 20 + ((width - 40) * Math.round((selected.elapsed / (span || 1)) * cols)) / cols,
            }}
          />
          {feeds.map((feed) => {
            const lane = events.filter((e) => e.post.source === feed)
            const stacks = new Map<number, typeof lane>()
            for (const e of lane) {
              const x = Math.round((e.elapsed / (span || 1)) * cols)
              if (!stacks.has(x)) stacks.set(x, [])
              stacks.get(x)!.push(e)
            }
            return (
              <div
                className="origin-row"
                key={feed}
                style={{
                  height: Math.max(
                    48,
                    8 + 40 * Math.max(...Array.from(stacks.values(), (a) => a.length)),
                  ),
                }}
              >
                <button
                  className="origin-feed"
                  title={'First on ' + feed + ' · +' + elapsed(lane[0].elapsed)}
                  onClick={() => jump(lane[0].index)}
                >
                  {feed}
                  <small>{count(lane.filter((e) => e.index < limit).length, 'post')}</small>
                </button>
                {[...stacks].map(([x, stack]) => (
                  <div
                    className="origin-stack"
                    key={x}
                    style={{ left: 'calc(' + (100 * x) / cols + '% - ' + (40 * x) / cols + 'px)' }}
                  >
                    {stack
                      .filter((e) => e.index < limit)
                      .map((e) => (
                        <button
                          key={e.index}
                          title={stamp.format(e.post.published) + ' · ' + e.post.title}
                          aria-label={'Inspect post ' + (e.index + 1) + ' on ' + feed}
                          aria-pressed={index === e.index}
                          onMouseEnter={() => highlight(e.index)}
                          onMouseLeave={() => highlight(-1)}
                          className={(e.firstFeed ? 'arrival ' : '') + (hot === e.index ? 'linked' : '')}
                          onClick={() => jump(e.index)}
                        />
                      ))}
                  </div>
                ))}
              </div>
            )
          })}
        </div>
      </div>
      <div className="origin-controls">
        <Button level="primary" className="run" onClick={toggle}>
          {playing ? 'Ⅱ Pause' : '▶ ' + (limit < events.length ? 'Resume' : 'Play spread')}
        </Button>
        <button aria-label="Previous post" disabled={!index} onClick={() => jump(index - 1)}>
          ◀
        </button>
        <span>
          {index + 1} / {events.length}
        </span>
        <button
          aria-label="Next post"
          disabled={index === events.length - 1}
          onClick={() => jump(index + 1)}
        >
          ▶
        </button>
        <span className="legend">
          <b /> First on feed
        </span>
      </div>
      <div className="origin-body">
        <section className="evidence" aria-live="polite">
          <div className="origin-kicker">
            {!selected.elapsed
              ? 'Earliest in sample'
              : selected.firstFeed
                ? 'First on ' + post.source
                : 'Related post'}{' '}
            · +{elapsed(selected.elapsed)}
          </div>
          <h3>
            <a href={post.url} target="_blank" rel="noreferrer">
              {post.title} ↗
            </a>
          </h3>
          <div className="origin-by">
            {post.source} · {selected.publisher}
          </div>
          <time>
            {new Date(post.published).toLocaleString(undefined, {
              dateStyle: 'medium',
              timeStyle: 'long',
            })}
          </time>
          {post.discussion && post.discussion !== post.url && (
            <a className="origin-link" href={post.discussion} target="_blank" rel="noreferrer">
              HN submission ↗
            </a>
          )}
          {selected.linked >= 0 && selected.linked < limit && (
            <button className="origin-link" onClick={() => jump(selected.linked)}>
              Same URL on {events[selected.linked].post.source} →
            </button>
          )}
          {selected.seen && (
            <button className="origin-link" onClick={() => locate(selected.match!, selected.seen)}>
              View {selected.kind} globe · {stamp.format(selected.seen)} →
            </button>
          )}
          {!selected.seen && (
            <button className="origin-link" onClick={() => locate(group)}>
              View conversation on globe →
            </button>
          )}
        </section>
        <div className="origin-log" aria-label="Chronological posts">
          {partial.map((e) => (
            <button
              key={e.index}
              onMouseEnter={() => highlight(e.index)}
              onMouseLeave={() => highlight(-1)}
              className={hot === e.index ? 'linked' : ''}
              aria-pressed={e.index === index}
              onClick={() => jump(e.index)}
            >
              <span>+{elapsed(e.elapsed)}</span>
              <span>{e.post.source}</span>
              <strong>{e.post.title}</strong>
            </button>
          ))}
        </div>
      </div>
      </div>
      <div className="prose">Timing alone can't show who influenced whom.</div>
      <Disclosure title="More">
        <p className="origin-note">
          The trace combines archived matches with the {group.stories.length} posts in this snapshot.
          Times show publication or feed submission. The first match is the earliest in this sample.
          Similar posts and timing alone cannot establish who influenced whom. Shared URLs are marked
          separately.{' '}
          {frames.length
            ? 'Archive searched from ' +
              stamp.format(frames[0].asOf) +
              ' through ' +
              stamp.format(snapshot.asOf) +
              '.'
            : 'Current discovery only.'}
          {gaps ? ' Archive coverage has gaps.' : ''}
        </p>
      </Disclosure>
    </>
  )
}
