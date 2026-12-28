import { useState, useMemo } from 'react'
import { narratives } from './narratives.ts'
import { stamp } from './TimeMachine.tsx'
import type { Story } from './narratives.ts'
import './narrative.css'

type Report = ReturnType<typeof narratives>
type Row = Report['path'][number]
function Source({ post }: { post: Story }) {
  return (
    <a className="n-source" target="_blank" rel="noreferrer" href={post.url}>
      <span>
        {post.source} · {stamp.format(post.published)} ↗
      </span>
      <b>{post.title}</b>
    </a>
  )
}
function Compare({ pair }: { pair: NonNullable<Report['common']> }) {
  return (
    <div className="n-pair">
      <Source post={pair.a.post} />
      <Source post={pair.b.post} />
    </div>
  )
}
function angles(row: Row) {
  return row.cues.map((c) => c.label).join(' / ') || 'Other coverage'
}
export function Narrative({ posts, asOf, expanded }: { posts: Story[]; asOf: number; expanded?: boolean }) {
  const [filter, set] = useState('')
  const all = useMemo(() => narratives(posts, asOf), [posts, asOf])
  const combos = all.feeds.flatMap((a, i) => all.feeds.slice(i + 1).map((b) => [a, b]))
  const picked = combos.find((c) => c.join('|') === filter)
  const view = picked
    ? narratives(
        all.path.map((e) => e.post).filter((p) => picked.includes(p.source)),
        asOf,
      )
    : all
  const { agreement, sharedEvent, opposition, common, shifts, path, feeds } = view
  const [first] = path
  const last = shifts.at(-1)
  const start = path.find((e) => e.cues.length)
  if (!first) return null
  return (
    <details className="narrative" open={expanded}>
      <summary>
        <span>Narrative intelligence</span>
        <span className="n-status">
          {opposition
            ? 'Opposing claims'
            : agreement
              ? 'Matching claims'
              : feeds.length + ' ' + (feeds.length === 1 ? 'feed' : 'feeds')}
        </span>
        {start && last && last !== start && (
          <b>
            Coverage shifted from {angles(start).toLowerCase().replaceAll(' / ', ' and ')} toward{' '}
            {last.fresh.map((c) => c.label.toLowerCase()).join(' and ')}.
          </b>
        )}
      </summary>
      <div className="n-content">
        {combos.length > 1 && (
          <label>
            Compare{' '}
            <select
              aria-label="Compare feeds"
              value={picked ? filter : ''}
              onChange={(e) => set(e.target.value)}
            >
              <option value="">All feeds</option>
              {combos.map((c) => (
                <option key={c.join('|')} value={c.join('|')}>
                  {c.join(' + ')}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="n-block">
          <h4>Emphasis by feed</h4>
          {view.profiles.map((p) => (
            <div className="n-profile" key={p.feed}>
              <span>
                {p.feed} · {p.total}
              </span>
              <div>
                {p.counts.length
                  ? p.counts.map((c) => (
                      <a
                        key={c.label}
                        target="_blank"
                        rel="noreferrer"
                        href={c.example.url}
                        title={c.example.title}
                      >
                        {c.label} {c.count}/{p.total} ↗
                      </a>
                    ))
                  : 'No clear angle'}
              </div>
            </div>
          ))}
          <small>Each count links to an example. One headline can have several angles.</small>
        </div>
        <div className="n-block">
          <h4>{agreement ? 'Matching claims' : sharedEvent ? 'Shared event' : 'Common ground'}</h4>
          {agreement ? (
            <Compare pair={agreement} />
          ) : sharedEvent ? (
            <>
              <p>
                Both headlines describe the same action, “{sharedEvent.a.event?.action}”, with
                overlapping details. Their interpretations may differ.
              </p>
              <Compare pair={sharedEvent} />
            </>
          ) : common ? (
            <>
              <p>
                Both headlines mention{' '}
                {new Intl.ListFormat('en').format(common.shared.slice(0, 4).map((w) => '“' + w + '”'))}.
                That alone doesn’t establish agreement.
              </p>
              <Compare pair={common} />
            </>
          ) : (
            <p>
              {feeds.length < 2
                ? 'Waiting for another feed with distinct coverage.'
                : 'No matching claim found across distinct publishers.'}
            </p>
          )}
        </div>
        <div className="n-block">
          <h4>Disagreement</h4>
          {opposition ? (
            <>
              <p>
                These headlines appear to make opposing claims. Check their timing and context before
                drawing conclusions.
              </p>
              <Compare pair={opposition} />
            </>
          ) : (
            <p>No directly opposing claims detected in this sample.</p>
          )}
        </div>
        <div className="n-block">
          <h4>How the framing changed</h4>
          {last && start && last !== start ? (
            <p>
              {start.post.source} highlighted {start.cues.map((c) => '“' + c.word + '”').join(', ')}.{' '}
              {last.post.published === start.post.published ? 'At the same time, ' : 'Later, '}
              {last.post.source} introduced {last.fresh.map((c) => '“' + c.word + '”').join(', ')} to
              this sample.
            </p>
          ) : (
            <p>Too little variation to identify a shift in emphasis.</p>
          )}
          <div className="n-path" tabIndex={0} aria-label="Headlines in chronological order">
            {path.map((e, i) => (
              <div key={e.post.url} className="n-row">
                <div className="n-tags">
                  {e.cues.length
                    ? e.cues.map((c) => (
                        <span key={c.label} data-new={e.fresh.includes(c) && i > 0}>
                          {c.label} · “{c.word}”
                        </span>
                      ))
                    : 'Other coverage'}
                </div>
                <Source post={e.post} />
              </div>
            ))}
          </div>
        </div>
        <small>
          Squares mark the first appearance of a new angle after the opening headline. Labels use
          headline wording. These are sampled posts. Audience opinion may differ. Repeated links and
          identical headlines count once.
        </small>
      </div>
    </details>
  )
}
