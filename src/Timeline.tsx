import { useId } from 'react'
import { Chip } from './UI.tsx'
import { useTimeMachine, localValue, stamp } from './TimeMachine.tsx'
import { historyGap, minute } from './history.ts'

export type TimelineCount = { value?: number; unit: string; period?: string }

export function Timeline({m, reportHours, setReportHours, fixedWindow, count, live, setLive, expanded, expand, chartLabel}: {
  m: ReturnType<typeof useTimeMachine>
  reportHours: number
  setReportHours: (hours: 1 | 6 | 24 | 168) => void
  fixedWindow?: string
  count: TimelineCount
  live: boolean
  setLive: (v: boolean) => void
  expanded: boolean
  expand: () => void
  chartLabel: string
}) {
  const options = useId()
  const caption = useId()
  const time = m.moment?.asOf
  const gap = !live && (!time || m.at - time > historyGap)
  const usable = m.frames.length > 0 && !m.loading && !m.error
  const selected = m.at ? stamp.format(m.at) : ''
  const windowLabel = reportHours === 168 ? '7d' : reportHours + 'h'
  const unit = count.value === 1 ? count.unit : count.unit === 'story' ? 'stories' : count.unit + 's'
  const countLabel = count.value === undefined || (!live && !time)
    ? (m.loading ? 'Loading history' : 'Count unavailable')
    : count.value.toLocaleString() + ' ' + unit
  const status = m.loading ? 'Loading history…'
    : m.error ? 'History unavailable.'
    : !m.frames.length ? 'No snapshots in this range.'
    : gap ? (time ? 'No snapshot near ' + selected + ' · Showing ' + stamp.format(time)
      : 'No snapshot at ' + selected + ' · First at ' + stamp.format(m.frames[0].asOf))
    : live ? chartLabel
    : (m.moment?.kind === 'reconstructed' ? 'Reconstructed · ' : 'Snapshot · ') + stamp.format(time!)
  function jump(t: number) {
    setLive(false)
    m.jump(t)
  }

  return <footer role="group" aria-label="Time Machine" className={'time-machine' + (expanded ? ' expanded' : '')}>
    <div className="time-count">
      <button className="expand" onClick={expand} aria-label={expanded ? 'Collapse Time Machine' : 'Expand Time Machine'}
        aria-expanded={expanded}>{expanded ? '−' : '+'}</button>
      <div>
        <strong>{countLabel}</strong>
        {count.value !== undefined && (live || time) && <small> · {count.period ?? windowLabel}</small>}
        {!expanded && !live && <small className="time-compact-state">{gap ? 'Snapshot gap' : selected}</small>}
      </div>
    </div>
    {fixedWindow ? <span className="fixed-window">{fixedWindow}</span> : <div className="ranges" role="group" aria-label="Reporting timeframe">
      <span>Reporting</span>
      {([1, 6, 24, 168] as const).map((hours, index) =>
        <Chip key={hours} aria-pressed={reportHours === hours}
          onClick={() => setReportHours(hours)}>
          {['1h', '6h', '24h', '7d'][index]}
        </Chip>)}
    </div>}
    <div className="time-playback">
      <button className="play" disabled={!m.canPlay}
        aria-label={m.playing ? 'Pause replay' : 'Play history'}
        onClick={() => { setLive(false); m.toggle() }}>
        {m.playing ? 'Ⅱ' : '▶'}
      </button>
      <div className="chart">
        {usable && <div className="axis" aria-hidden="true">
          {[0, 1/3, 2/3, 1].map(f => {
            const point = new Date(m.start + (m.end - m.start) * f)
            return <span key={f}>{f === 1 ? 'Latest' : m.hours > 24
              ? point.toLocaleDateString([], { month:'short', day:'numeric' })
              : point.toLocaleTimeString([], { hour:'2-digit', minute:'2-digit', hourCycle:'h23' })}</span>
          })}
        </div>}
        <input type="range" min={0} max={m.end - m.start} step="any"
          aria-label="Replay time" aria-describedby={caption}
          aria-valuetext={gap ? status : selected || status} value={Math.max(0, m.at - m.start)}
          disabled={!usable}
          onKeyDown={event => {
            if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
            event.preventDefault()
            if (event.key === 'ArrowRight') jump(m.frames[time ? m.index + 1 : 0]?.asOf ?? m.end)
            else jump(m.frames[m.index - 1]?.asOf ?? m.start)
          }}
          onChange={event => jump(m.start + Number(event.target.value))}/>
      </div>
      <button className="time-options" aria-label="Replay options" popoverTarget={options}>Replay {m.hours === 168 ? '7d' : m.hours + 'h'}</button>
      <div id={options} className="replay-options" popover="auto">
        <label>Replay depth
          <select value={m.hours} onChange={event => m.changeRange(Number(event.target.value) as typeof m.hours, live ? undefined : m.at)}>
            {[1,6,24,168].map(hours => <option key={hours} value={hours}>{hours === 168 ? '7 days' : hours === 1 ? '1 hour' : hours + ' hours'}</option>)}
          </select>
        </label>
        <label>Jump to date and time
          <input type="datetime-local" min={localValue(m.start)} max={localValue(m.end)}
            disabled={!usable} value={m.at ? localValue(m.at) : ''}
            onChange={event => {
              const t = Date.parse(event.target.value)
              if (Number.isFinite(t)) jump(t + minute - 1)
            }}/>
        </label>
        <label>Playback speed
          <select value={m.speed} onChange={event => m.setSpeed(Number(event.target.value))}>
            {[0.5, 1, 2, 4].map(speed => <option key={speed} value={speed}>{speed}×</option>)}
          </select>
        </label>
      </div>
    </div>
    <div className="time-caption" id={caption} data-gap={gap}>
      <span>{status}</span>
      {m.error ? <button onClick={m.retry}>Retry</button> :
        usable && <span className="gap-key"><i aria-hidden="true"/> No snapshot</span>}
    </div>
  </footer>
}
