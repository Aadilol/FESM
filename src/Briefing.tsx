import { ConversationPinButton, PinsContext } from './Pinned.tsx'
import { transitionPage } from './motion.ts'
import { Button, Link } from './UI.tsx'
import { Narrative } from './Narrative.tsx'
import { useState, useMemo, useRef, useEffect, useContext } from 'react'
import { digest } from './brief.ts'
import type { Conversation, Snapshot, Story } from './topics.ts'
import { Media } from './Card.tsx'
import { stamp } from './TimeMachine.tsx'
import './briefing.css'
import { DailyEdition, type EditionProps } from './DailyEdition.tsx'

const link = { target: '_blank', rel: 'noreferrer' }
const names = (posts: Story[]) =>
  new Intl.ListFormat('en').format([...new Set(posts.map((p) => p.source))])
const number = (i: number) => String(i + 1).padStart(2, '0')
type Props = {
  initial?: string
  data: Snapshot
  trace: (g: Conversation) => void
  explore: (g: Conversation) => void
}

export function Briefing({
  initial,
  onSelect,
  data,
  trace,
  explore,
  compare,
  editionProps,
}: Props & { compare: () => void; editionProps: EditionProps; onSelect: (key: string | undefined) => void }) {
  const daily = initial === undefined
  const [requested] = useState(initial)
  const briefs = useMemo(() => daily ? [] : digest(data, requested), [daily, data, requested])
  const panel = useRef<HTMLElement>(null)
  function switchPage() {
    transitionPage('brief', daily ? 1 : -1, () => {
      onSelect(daily ? '' : undefined)
      panel.current?.scrollTo(0,0)
      panel.current?.focus({preventScroll:true})
    })
  }
  const current = briefs.find((b) => b.group.key === initial) ?? briefs[0]
  const other = data.clusters
    .flatMap((c) => c.stories)
    .filter(
      (s) =>
        s.published <= data.asOf &&
        data.asOf - s.published < 86400000 &&
        !briefs.some((b) => b.posts.some((p) => p.url === s.url)),
    )
    .sort((a, b) => b.published - a.published)
  const extra = [
    ['Guardian Culture', 'NPR Music', 'Variety', 'Dezeen'],
    ['BBC Business', 'MarketWatch'],
    ['ScienceDaily', 'NASA', 'arXiv', 'YouTube Science'],
    ['BBC World', 'Guardian World', 'Al Jazeera', 'CNA Asia', 'YouTube News'],
  ]
    .map((section) => other.find((s) => section.includes(s.source)))
    .filter((s) => !!s)
  return (
    <section ref={panel} id="view-content" tabIndex={-1} className="emerging briefing" aria-label={daily ? 'Daily briefing' : 'Internet conversations'}>
      <div className="edition">
        <div hidden={!daily}>
          <DailyEdition {...editionProps} at={data.asOf} onConversations={switchPage}/>
        </div>
        {!daily && <>
        <div className="daily">
          <div className="daily-head">
            <h1>Internet conversations</h1>
            <div className="daily-options">
              <span>{data.discovery.scanned.toLocaleString()} posts sampled</span>
              <Button level="tertiary" onClick={switchPage}>← Daily briefing</Button>
            </div>
          </div>
        </div>
        {current ? (
          <div className="columns">
            <div className="brief-list" role="group" aria-label="Choose a conversation">
              {briefs.map((b, i) => (
                <button
                  key={b.group.key}
                  aria-pressed={current === b}
                  aria-controls="conversation-reader"
                  onClick={() => onSelect(b.group.key)}
                >
                  <span>{number(i)}</span>
                  <div>
                    <strong>{b.group.name}</strong>
                    <small>
                      {b.posts.length} {b.posts.length === 1 ? 'post' : 'posts'} · {b.feeds.length}{' '}
                      {b.feeds.length === 1 ? 'feed' : 'feeds'}
                    </small>
                  </div>
                </button>
              ))}
              <Button level="tertiary" onClick={compare}>
                Compare communities →
              </Button>
            </div>
            <Reader key={current.group.key} b={current} data={data} trace={trace} explore={explore} />
          </div>
        ) : (
          <p className="no-brief">
            No conversations with enough matching posts at this moment. Try another point on the
            timeline.
          </p>
        )}
        {extra.length > 0 && (
          <div className="elsewhere">
            <div>Elsewhere today</div>
            <div>
              {extra.map((p) => (
                <a {...link} href={p.url} key={p.url}>
                  <small>{p.source} ↗</small>
                  <strong>{p.title}</strong>
                </a>
              ))}
            </div>
          </div>
        )}
        </>}
      </div>
    </section>
  )
}

function Reader({ b, data, trace, explore }: Props & { b: ReturnType<typeof digest>[number] }) {
  const { group, posts, theme, angle, recent, prior, joined } = b
  const pins = useContext(PinsContext)
  useEffect(() => {
    pins?.openConversation(group,data.discovery.asOf || data.asOf)
  }, [group.key])
  const [failed, fail] = useState('')
  const pic = (p: Story) => data.media?.[p.url] || p.image
  const lead =
    posts.find((p) => pic(p) && (!theme || theme.refs.includes(p))) ?? theme?.refs[0] ?? posts[0]
  const image = pic(lead)
  const refs = (items: Story[]) =>
    [...new Set(items)].map((p) => (
      <a
        className="cite"
        key={p.url}
        href={p.url}
        {...link}
        title={p.title}
        aria-label={'[' + (posts.indexOf(p) + 1) + '] ' + p.source + ' ↗ ' + p.title + ' (opens in a new tab)'}
      >
        [{posts.indexOf(p) + 1}] {p.source} ↗
      </a>
    ))
  const context = [lead, ...posts].find(
    (p) => data.excerpts?.[p.url] && data.excerpts[p.url] !== p.title,
  )
  const other = posts.find((p) => p.source !== lead.source && p.title.length <= 140)
  const driver = [...b.feeds]
    .map((f) => recent.filter((p) => p.source === f))
    .sort((a, b) => b.length - a.length)[0]
  const dominant = driver.length > 1 && driver.length > recent.length / 2
  const evidence = context ? [context] : other ? [other] : (theme?.refs ?? posts).slice(0,3)
  const peak = Math.max(1, recent.length, prior.length)
  return (
    <article className="reader" id="conversation-reader" aria-labelledby="conversation-title" aria-live="polite">
      <div className="conversation-title">
        <div>
          <small>{posts.length} posts · {b.feeds.length} {b.feeds.length === 1 ? 'feed' : 'feeds'} · Past 24h</small>
          <h2 id="conversation-title">{group.name}</h2>
        </div>
        <ConversationPinButton group={group} at={data.discovery.asOf || data.asOf}/>
      </div>
      <a className="lead" {...link} href={lead.url}>
        {image && failed !== image && <Media key={image} url={image} fail={() => fail(image)} />}
        <div>
          <small>
            Featured post · {lead.source} · {stamp.format(lead.published)}&nbsp;↗
          </small>
          <strong>{lead.title}</strong>
        </div>
      </a>
      <div className="note">
        <h3>What’s driving it</h3>
        <div>
        <p>
          {context ? (
            <>
              {context.source} reports “{data.excerpts?.[context.url]}”
            </>
          ) : other ? (
            <>
              {other.source} also covered the topic with “{other.title}”.
            </>
          ) : theme ? (
            <>
              {theme.refs.length} of {posts.length} posts mention “{theme.phrase}” across{' '}
              {names(theme.refs)}.
            </>
          ) : (
            <>
              FESM grouped related coverage from {names(posts)}.
            </>
          )}
          {dominant && (
            <>
              {' '}
              {driver[0].source} contributed {driver.length} of the {recent.length} posts in the last six
              hours.
            </>
          )}
        </p>
        <div className="conversation-refs">{refs([...evidence,...(dominant ? driver.slice(0,3) : [])])}</div>
        </div>
      </div>
      <div className="note">
        <h3>What changed</h3>
        <div>
        <div className="conversation-activity">
          {[prior.length,recent.length].map((count,i)=>
            <div key={i}>
              {i ? 'Last 6h' : 'Previous 6h'}
              <b>{count} {count === 1 ? 'post' : 'posts'}</b>
              <i aria-hidden="true" style={{width:100*count/peak+'%'}}/>
            </div>)}
        </div>
        <p>
          {angle ? (
            <>
              {' '}
              “{angle.phrase}” first appeared in the last six hours of this sample.
            </>
          ) : joined.length ? (
            <>
              {' '}
              {names(joined)} joined the conversation in the last six hours.
            </>
          ) : (
            <>
              {' '}
              Latest post from {posts[0].source} at {stamp.format(posts[0].published)}.
            </>
          )}
        </p>
        <div className="conversation-refs">{refs((angle?.refs ?? (joined.length ? joined : [posts[0]])).slice(0,3))}</div>
        </div>
      </div>
      <div className="brief-actions">
        <Button onClick={() => trace(group)}>Trace origin →</Button>
        <Button onClick={() => explore(group)}>On globe →</Button>
      </div>
      <Narrative posts={posts} asOf={data.asOf} />
      <details>
        <summary>View evidence · {posts.length} posts</summary>
        {posts.map((p, i) => (
          <Link className="proof" key={p.url} {...link} href={p.url}>
            <small>
              [{i + 1}] {p.source} · {stamp.format(p.published)} ↗
            </small>
            <strong>{p.title}</strong>
          </Link>
        ))}
      </details>
    </article>
  )
}
