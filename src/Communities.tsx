import { useEffect, useState, useMemo } from 'react'
import { Button } from './UI.tsx'
import { compare, comparisonSample, communities, sections } from './communities.ts'
import type { Snapshot, Conversation } from './topics.ts'
import { stamp } from './TimeMachine.tsx'
import './communities.css'
const pct = (n: number) => (n > 0 && n < 0.01 ? '<1%' : Math.round(n * 100) + '%')
export function Communities({ data, trace, onSampleCount }: { data: Snapshot; trace: (g: Conversation) => void; onSampleCount?: (count: number) => void }) {
  const [pair, setPair] = useState(['Developers', 'News'])
  const [selected, select] = useState(-1)
  const [showAll, setShowAll] = useState(false)
  const { sides, rows, links, sample, highlight } = useMemo(() => compare(data, pair[0], pair[1]), [data, pair])
  const total = sides.reduce((sum, side) => sum + side.total, 0)
  useEffect(() => onSampleCount?.(total), [onSampleCount, total])
  const visible = showAll ? rows : rows.slice(0, 5)
  const current = visible.find(row => row.id === selected) ?? visible[0]
  const showPercent = sample !== 'counts'
  const lead = highlight && highlight.gap < 0 ? 1 : 0
  return (
    <div className="communities">
      <div className="com-head">
        {sides.map((c, i) => (
          <div key={i}>
            <select
              aria-label={i ? 'Second community' : 'First community'}
              value={c.name}
              onChange={(e) => {
                const n = e.target.value
                setPair(pair.map((p, j) => (j === i ? n : p === n ? pair[i] : p)))
                select(-1)
                setShowAll(false)
              }}
            >
              {communities.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
            <small>
              {c.total.toLocaleString()} {c.total === 1 ? 'post' : 'posts'}
              {comparisonSample(c.total) !== 'full' && <span className="com-sample">
                {c.total < 10 ? 'Insufficient sample' : 'Limited sample'}
              </span>}
            </small>
            <details>
              <summary>Feed breakdown</summary>
              {Object.entries(sections)
                .filter(([, name]) => name === c.name)
                .map(([source]) => (
                  <div key={source}>
                    {source} · {Object.entries(c.sources).find(([k]) => k === source)?.[1] ?? 0}
                  </div>
                ))}
            </details>
          </div>
        ))}
      </div>
      {!!data.asOf && !data.coverage && <p className="com-guide">This archived comparison uses saved posts.</p>}
      {sample === 'counts' && <p className="com-guide">
        Showing post counts. Each community needs at least 10 posts before shares are displayed.
      </p>}
      {sample === 'limited' && <p className="com-guide">
        One or both communities have fewer than 30 posts. Read their percentages alongside the counts.
      </p>}
      {highlight && <p className="com-guide com-highlight">
        <strong>{highlight.topic.name}</strong> accounts for {pct(highlight.shares[lead])} of posts from {pair[lead]}{' '}
        and {pct(highlight.shares[1 - lead])} of posts from {pair[1 - lead]}.
      </p>}
      <div className="com-body">
        <div className="com-table">
          <div className="com-line">
            <span>{pair[0]}</span>
            <span>Topic</span>
            <span>{pair[1]}</span>
          </div>
          {visible.map((row) => (
            <button
              className="com-line"
              key={row.id}
              aria-pressed={row === current}
              onClick={() => select(row.id)}
            >
              {row.shares.map((share, i) => (
                <span key={i} className="com-value">
                  <span>{showPercent ? pct(share) : row.counts[i] + (row.counts[i] === 1 ? ' post' : ' posts')}</span>
                  {showPercent && <small>{row.counts[i]} of {sides[i].total}</small>}
                  {showPercent && <i aria-hidden>
                    {Array.from({ length: share ? Math.ceil(share * 16) : 0 }, (_, k) => <b key={k}/>)}
                  </i>}
                </span>
              ))}
              <strong>{row.topic.name}</strong>
            </button>
          ))}
          {rows.length > 5 && <Button level="tertiary" onClick={() => setShowAll(!showAll)}>
            {showAll ? 'Show top five' : 'Show all ' + rows.length + ' topics'}
          </Button>}
        </div>
        <div className="com-read">
          {current ? (
            <>
              <h2>{current.topic.name}</h2>
              {sides.map((c) => (
                <div key={c.name}>
                  <div className="com-label">
                    {c.name} · {c.counts[current.id] ?? 0} of {c.total}
                  </div>
                  {c.examples[current.id]?.map((p) => (
                    <a className="proof" key={p.url} href={p.url} target="_blank" rel="noreferrer">
                      <small>
                        {p.source} · {stamp.format(p.published)} ↗
                      </small>
                      <strong>{p.title}</strong>
                    </a>
                  ))}
                  {!c.counts[current.id] && <small>No matching posts in this sample.</small>}
                </div>
              ))}
            </>
          ) : (
            <small>No posts available at this time.</small>
          )}
        </div>
      </div>
      <div className="com-links">
        <h2>Shared conversations</h2>
        <small>
          Earliest matches in each group’s current sample. Open a trace to check the wider archive.
        </small>
        {links.map(({ group, a, b }) => (
          <button key={group.key} onClick={() => trace(group)}>
            <strong>{group.name}</strong>
            <span>
              {a.source} · {stamp.format(a.published)}
            </span>
            <span>
              {b.source} · {stamp.format(b.published)}
            </span>
            <span>Trace origin →</span>
          </button>
        ))}
        {!links.length && <div>No shared conversation detected in this window.</div>}
      </div>
    </div>
  )
}
