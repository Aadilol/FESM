import { useState, useMemo } from 'react'
import { compare, communities, sections } from './communities.ts'
import type { Snapshot, Conversation } from './topics.ts'
import { stamp } from './TimeMachine.tsx'
import './communities.css'
const pct = (n: number) => (n > 0 && n < 0.01 ? '<1%' : Math.round(n * 100) + '%')
export function Communities({ data, trace }: { data: Snapshot; trace: (g: Conversation) => void }) {
  const [pair, setPair] = useState(['Developers', 'News'])
  const [selected, select] = useState(-1)
  const { sides, rows, links } = useMemo(() => compare(data, pair[0], pair[1]), [data, pair])
  const current = rows.find((r) => r.id === selected) ?? rows[0]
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
              }}
            >
              {communities.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
            <small>
              {c.total.toLocaleString()} posts {c.total < 10 ? <mark>Sparse sample</mark> : ''}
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
      {!data.coverage && <div className="com-guide">Archive sample only. Shares use saved posts.</div>}
      <div className="com-body">
        <div className="com-table">
          <div className="com-line">
            <span>{pair[0]}</span>
            <span>Topic</span>
            <span>{pair[1]}</span>
          </div>
          {rows.map((row) => (
            <button
              className="com-line"
              key={row.id}
              aria-pressed={row === current}
              onClick={() => select(row.id)}
            >
              {row.shares.map((v, i) => (
                <span key={i} title={sides[i].counts[row.id] + ' of ' + sides[i].total}>
                  {sides[i].total ? pct(v) : '—'}
                  <i aria-hidden>
                    {Array.from({ length: v ? Math.ceil(v * 16) : 0 }, (_, k) => (
                      <b key={k} />
                    ))}
                  </i>
                </span>
              ))}
              <strong>{row.topic.name}</strong>
            </button>
          ))}
        </div>
        <div className="com-read">
          {current ? (
            <>
              <h2>{current.topic.name}</h2>
              {sides.map((c) => (
                <div key={c.name}>
                  <div className="com-label">
                    {c.name} · {c.counts[current.id]} of {c.total}
                  </div>
                  {c.examples[current.id].map((p) => (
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
