import { Chip } from './UI.tsx'
import { useTimeMachine, localValue, stamp } from './TimeMachine.tsx'
import { offline } from './pulse.ts'
import { minute } from './history.ts'
export function Timeline({
  m,
  total,
  live,
  setLive,
  expanded,
  expand,
}: {
  m: ReturnType<typeof useTimeMachine>
  total: number
  live: boolean
  setLive: (v: boolean) => void
  expanded: boolean
  expand: () => void
}) {
  function jump(t: number) {
    setLive(false)
    m.jump(t)
  }
  const time = m.moment?.asOf ?? 0
  return (
    <footer
      onClick={(e) => {
        if (!expanded && (innerWidth <= 800 || (innerWidth <= 1024 && innerHeight <= 500)) && !(e.target as HTMLElement).closest('button')) expand()
      }}
      className={expanded ? 'expanded' : ''}
    >
      <button className="expand" onClick={expand} aria-label="Toggle timeline" aria-expanded={expanded}>
        {expanded ? '−' : '+'}
      </button>
      <strong>
        {total.toLocaleString('en-US')} posts / {m.hours === 168 ? '7d' : m.hours + 'h'}
      </strong>
      <button
        className="play"
        disabled={m.frames.length < 2 || m.loading}
        aria-label={m.playing ? 'Pause replay' : 'Play history'}
        onClick={() => {
          setLive(false)
          m.toggle()
        }}
      >
        {m.playing ? 'Ⅱ' : '▶'}
      </button>
      <div className="chart">
        <div className="axis">
          {[0, 0.33, 0.67, 1].map((f) => (
            <span key={f}>
              {f === 1
                ? 'Now'
                : m.hours > 24
                  ? new Date(m.start + (m.end - m.start) * f).toLocaleDateString([], {
                      month: 'short',
                      day: 'numeric',
                    })
                  : new Date(m.start + (m.end - m.start) * f).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                      hourCycle: 'h23',
                    })}
            </span>
          ))}
        </div>
        <input
          type="range"
          min={0}
          max={m.end - m.start}
          step="any"
          aria-label="Rewind globe"
          aria-valuetext={stamp.format(time)}
          value={m.at - m.start}
          disabled={m.frames.length < 2 || m.loading}
          onKeyDown={(e) => {
            if (['ArrowRight', 'ArrowLeft'].includes(e.key)) {
              e.preventDefault()
              jump(m.frames[m.index + (e.key === 'ArrowRight' ? 1 : -1)]?.asOf ?? m.at)
            }
          }}
          onChange={(e) => jump(m.start + Number(e.target.value))}
        />
        {m.error ? (
          <button onClick={m.retry}>Retry history</button>
        ) : time > 0 ? (
          <label
            style={{
              left:
                'clamp(min(100%, ' +
                (live ? 100 : 228) +
                'px), ' +
                Math.min(1, (m.at - m.start) / (m.end - m.start || 1)) * 100 +
                '%, 100%)',
            }}
          >
            {!live && (m.at - time > 30 * minute ? 'Gap · ' : m.moment?.kind + ' · ')}
            {stamp.format(time)}
            <input
              type="datetime-local"
              aria-label="Jump to date and time"
              min={localValue(m.start)}
              max={localValue(m.end)}
              value={localValue(time)}
              onChange={(e) => {
                const t = Date.parse(e.target.value)
                if (isFinite(t)) jump(t + minute - 1)
              }}
            />
          </label>
        ) : (
          <span>{m.loading ? '▪ ▪ ▪' : 'Awaiting data'}</span>
        )}
      </div>
      <div className="ranges">
        {([1, 6, 24, 168] as const).map((v, i) => (
          <Chip
            key={v}
            aria-pressed={m.hours === v}
            onClick={() => {
              m.pause()
              m.jump(m.end)
              m.changeRange(v)
              setLive(true)
            }}
          >
            {['1h', '6h', '24h', '7d'][i]}
          </Chip>
        ))}
        <button
          disabled={live}
          onClick={() => {
            m.pause()
            m.jump(m.end)
            setLive(true)
            m.retry()
          }}
        >
          {live ? (offline ? 'Snapshot' : 'Live') : offline ? 'Latest' : 'Back to live'}
        </button>
      </div>
    </footer>
  )
}
