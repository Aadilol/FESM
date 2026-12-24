import { Button, Chip, Disclosure, Link } from './UI.tsx'
import { useContext, useMemo, useRef, useState } from 'react'
import { conversationPublisher, firstSignal, type NewsSignal, type Signal } from './emerging.ts'
import { type Moment } from './history.ts'
import { type Conversation, type Snapshot } from './topics.ts'
import { stamp } from './TimeMachine.tsx'
import { countries } from './geography.ts'
import { publisherName } from './news.ts'
import { EvolutionContext } from './EvolutionPanel.tsx'
import './emerging.css'

type Props = {
  data: Snapshot
  frames: Moment[]
  signals: Signal[]
  news: NewsSignal[]
  live: boolean
  brief: (g: Conversation) => void
  explore: (g: Conversation) => void
  trace: (g: Conversation) => void
  rewind: (t: number) => void
}
type Item =
  | { kind: 'News'; key: string; signal: NewsSignal }
  | { kind: 'Conversations'; key: string; signal: Signal }

const types = ['All', 'News', 'Conversations'] as const
const strengths = ['All strengths', 'Strong signals', 'Gaining traction'] as const
const country = (code: string) => countries.find(place => place.code === code)?.name ?? code
const quantity = (value: number, noun: string) => value + ' ' + noun + (value === 1 ? '' : 's')

export function Emerging({data, frames, signals, news, live, brief, explore, trace, rewind}: Props) {
  const [kind, setKind] = useState<typeof types[number]>('All')
  const [strength, setStrength] = useState<typeof strengths[number]>('All strengths')
  const [multi, setMulti] = useState(false)
  const [key, select] = useState('')
  const [limit, setLimit] = useState(12)
  const detail = useRef<HTMLElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const openStory = useContext(EvolutionContext)
  const items = useMemo(() => {
    const newsItems: Item[] = news.map(signal => ({ kind: 'News', key: 'news-' + signal.key, signal }))
    const conversations: Item[] = signals.map(signal => ({
      kind: 'Conversations', key: 'conversation-' + signal.group.key, signal,
    }))
    return Array.from({length: Math.max(newsItems.length, conversations.length)}, (_, i) =>
      [newsItems[i], conversations[i]].filter((item): item is Item => !!item)).flat()
      .sort((a, b) => Number(b.signal.strong) - Number(a.signal.strong))
  }, [news, signals])
  const eligible = items.filter(item =>
    (kind === 'All' || item.kind === kind) &&
    (!multi || item.kind === 'News' || item.signal.feeds > 1))
  const strongCount = eligible.filter(item => item.signal.strong).length
  const strengthCounts = [eligible.length, strongCount, eligible.length - strongCount]
  const visible = eligible.filter(item =>
    strength === 'All strengths' || item.signal.strong === (strength === 'Strong signals'))
  const opened = visible.find(item => item.key === key)
  const conversation = opened?.kind === 'Conversations' ? opened.signal : undefined
  const activeNews = opened?.kind === 'News' ? opened.signal : undefined
  const first = useMemo(() => conversation && firstSignal(conversation, frames, data.asOf, multi),
    [conversation, frames, data.asOf, multi])

  function returnToList() {
    select('')
    requestAnimationFrame(() => trigger.current?.focus({preventScroll:true}))
  }

  return <section id="view-content" tabIndex={-1} className="emerging emerging-feed" aria-label="Emerging">
    <div className="radar" data-detail={!!opened}>
      <div className="emerging-heading">
        <h1>Emerging</h1>
        <p>{live ? 'Recent increases in coverage and conversation' : data.asOf ? 'At ' + stamp.format(data.asOf) : 'No snapshot for this time'}</p>
      </div>
      <div className="emerging-toolbar">
        <div role="group" aria-label="Signal type">
          {types.map(type => <Chip key={type} aria-pressed={kind === type}
            onClick={() => { setKind(type); select(''); setLimit(12) }}>
            {type} {type === 'All' ? items.length : type === 'News' ? news.length : signals.length}
          </Chip>)}
        </div>
        <div role="group" aria-label="Signal strength" className="emerging-strengths">
          {strengths.map((label, index) => <Chip key={label} aria-pressed={strength === label}
            onClick={() => { setStrength(label); select(''); setLimit(12) }}>
            {label} {strengthCounts[index]}
          </Chip>)}
        </div>
        {kind !== 'News' && <Disclosure title="More filters">
          <label>
            <input type="checkbox" checked={multi} onChange={event => { setMulti(event.target.checked); select('') }}/>
            Conversations on multiple feeds only
          </label>
        </Disclosure>}
      </div>

      <div className="emerging-columns">
        <div className="emerging-list">
          {visible.length ? <ul aria-label="Signals">
            {visible.slice(0, limit).map(item => <li key={item.key}>
              <button aria-pressed={opened === item} onClick={event => {
                trigger.current = event.currentTarget
                select(item.key)
                requestAnimationFrame(() => detail.current?.focus({preventScroll:false}))
              }}>
                <span className="emerging-meta" data-strong={item.signal.strong}>
                  {item.kind === 'News' ? country(item.signal.report.code) + ' · News' : 'Conversation'}
                  {' · '}{item.signal.strong ? 'Strong signal' : 'Gaining traction'}
                </span>
                <strong>{item.signal.title}</strong>
                <span className="emerging-meta">
                  {item.kind === 'News' ? quantity(item.signal.recent, 'new publisher') + ' in 3h'
                    : quantity(item.signal.recent, 'post') + ' in 2h'}
                </span>
              </button>
            </li>)}
          </ul> : <p className="emerging-empty">{items.length ? 'No signals match these filters.'
            : data.asOf ? 'No qualifying signals at this time. Try a different point in the Time Machine.'
            : 'No snapshot is available at this time.'}</p>}
          {limit < visible.length && <Button level="tertiary" onClick={() => setLimit(limit + 12)}>Show more signals</Button>}
        </div>

        {opened ? <article className="emerging-detail" tabIndex={-1} ref={detail} aria-label="Signal details">
          <Button className="emerging-back" level="tertiary" onClick={returnToList}>← Back to signals</Button>
          <h2>{opened.signal.title}</h2>
          <p>{activeNews
            ? quantity(activeNews.recent, 'publisher') + ' joined coverage in the last three hours, compared with ' + activeNews.previous + ' in the previous three.'
            : conversation && quantity(conversation.recent, 'post') + ' in the last two hours, compared with ' +
              conversation.previous + ' in the previous two. ' + quantity(conversation.publishers, 'publisher') +
              ' across ' + quantity(conversation.feeds, 'feed') + '.'}</p>
          {activeNews && <Button level="primary" onClick={() => openStory(activeNews.report, data.asOf, {story:activeNews.story})}>
            Story details
          </Button>}
          {conversation && <div className="emerging-actions">
            <Button level="primary" onClick={() => brief(conversation.group)}>Read brief →</Button>
            <Button level="tertiary" onClick={() => explore(conversation.group)}>On globe →</Button>
            <Button level="tertiary" onClick={() => trace(conversation.group)}>Trace origin →</Button>
          </div>}
          <Disclosure title="Recent evidence">
            {activeNews ? activeNews.posts.map(report => <Link key={report.url} href={report.url}>
              <span>{publisherName(report.source)} · {stamp.format(report.published)}</span>
              <strong>{report.title} ↗</strong>
            </Link>) : conversation?.posts.map(post => <Link key={post.url} href={post.url}>
              <span>{post.source} · {conversationPublisher(post)} · {stamp.format(post.published)}</span>
              <strong>{post.title} ↗</strong>
            </Link>)}
          </Disclosure>
          <Disclosure title="Activity over 24 hours">
            <div className="scan-plot" role="img" aria-label={(activeNews ? 'New publishers per three hours: ' : 'Posts per two hours: ') + opened.signal.bins.join(', ')}>
              {opened.signal.bins.map((count, index) => <div key={index} aria-hidden="true">
                <span>{count || ''}</span>
                {Array.from({length:Math.min(count, 7)}, (_, i) => <b key={i}/>)}
              </div>)}
            </div>
            {first && <Button level="tertiary" onClick={() => {
              select('conversation-' + first.group.key)
              rewind(first.frame.asOf)
            }}>First qualifying snapshot · {stamp.format(first.frame.asOf)}</Button>}
          </Disclosure>
          <Disclosure title="Detection method">
            {activeNews ? <p>News signals use each publisher’s first report in the past 48 hours. A story needs at least two
              new publishers and faster growth than in the previous three hours. Strong signals need at least three
              new publishers and an increase of two or more. Reprints with the same headline count once.</p>
              : <p>Conversations need at least two publishers and more posts than in the prior two hours.
                Strong signals need three publishers, two feeds, and enough earlier coverage to compare.
                Baseline per two hours: {conversation?.baseline?.toFixed(1) ?? 'too little history'}.</p>}
          </Disclosure>
        </article> : null}
      </div>
    </div>
  </section>
}
