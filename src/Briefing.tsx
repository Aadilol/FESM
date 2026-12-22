import { Share } from './Share.tsx'
import { Popover, Button, Link, Tab } from './UI.tsx'
import { Communities } from './Communities.tsx'
import { Narrative } from './Narrative.tsx'
import { useState, useMemo } from 'react'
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
  data,
  trace,
  explore,
  community,
  compare,
  editionProps,
}: Props & { community: boolean; compare: () => void; editionProps: EditionProps }) {
  const [daily, setDaily] = useState(!initial)
  const [selected, select] = useState(initial)
  const briefs = useMemo(() => daily || community ? [] : digest(data, initial), [daily, community, data, initial])
  const current = briefs.find((b) => b.group.key === selected) ?? briefs[0]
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
    <section className="emerging briefing" aria-label={community ? 'Compare' : 'Daily briefing'}>
      <div className="edition">
        {!community && <div className="edition-tabs" role="group" aria-label="Briefing view">
          <Tab aria-pressed={daily} onClick={() => setDaily(true)}>Edition</Tab>
          <Tab aria-pressed={!daily} onClick={() => setDaily(false)}>Conversations</Tab>
        </div>}
        {!community && daily ? <DailyEdition {...editionProps} at={data.asOf}/> : <>
        <div className="dateline">
          <h1>{community ? 'Compare' : 'Conversations'}</h1>
          <span>{data.asOf ? stamp.format(data.asOf) + ' · Past 24h' : 'Waiting for posts'}</span>
          <span>
            {community ? 'Feed samples' : data.discovery.scanned.toLocaleString() + ' posts sampled'}
            <Popover>
              {community
                ? 'Shares compare unique sampled posts within each group. Groups describe feeds, not public opinion.'
                : 'Discovery samples up to 3,000 posts across communities and feeds. See Settings for the mix. The timeline counts all qualifying posts in its selected range. Recent activity compares two six-hour windows within the daily total.'}
            </Popover>
          </span>
        </div>
        <p className="intro">
          {community
            ? 'Compare the share of posts each group devotes to a topic.'
            : 'Explore the conversations drawing attention across feeds.'}
        </p>
        {community ? (
          <Communities data={data} trace={trace} />
        ) : current ? (
          <div className="columns">
            <div className="brief-list">
              {briefs.map((b, i) => (
                <button
                  key={b.group.key}
                  aria-pressed={current === b}
                  onClick={() => select(b.group.key)}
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
        {!community && extra.length > 0 && (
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
  const [failed, fail] = useState('')
  const pic = (p: Story) => data.media?.[p.url] || p.image
  const lead =
    posts.find((p) => pic(p) && (!theme || theme.refs.includes(p))) ?? theme?.refs[0] ?? posts[0]
  const image = pic(lead)
  const refs = (items: Story[]) =>
    items.slice(0, 3).map((p) => (
      <a
        className="cite"
        key={p.url}
        href={p.url}
        {...link}
        title={p.title}
        aria-label={'[' + (posts.indexOf(p) + 1) + '] Open ' + p.title}
      >
        [{posts.indexOf(p) + 1}]
      </a>
    ))
  const context = [lead, ...posts].find(
    (p) => data.excerpts?.[p.url] && data.excerpts[p.url] !== p.title,
  )
  const other = posts.find((p) => p.source !== lead.source && p.title.length <= 140)
  const driver = [...b.feeds]
    .map((f) => recent.filter((p) => p.source === f))
    .sort((a, b) => b.length - a.length)[0]
  return (
    <article className="reader" aria-live="polite">
      <a className="lead" {...link} href={lead.url}>
        {image && failed !== image && <Media key={image} url={image} fail={() => fail(image)} />}
        <div>
          <small>
            {lead.source} · {stamp.format(lead.published)} ↗
          </small>
          <h2>{lead.title}</h2>
        </div>
      </a>
      <div className="note">
        <span>What’s driving it</span>
        <p>
          {context ? (
            <>
              {context.source} reports “{data.excerpts?.[context.url]}” {refs([context])}
            </>
          ) : other ? (
            <>
              {other.source} also covered the topic with “{other.title}”. {refs([other])}
            </>
          ) : theme ? (
            <>
              {theme.refs.length} of {posts.length} headlines mention “{theme.phrase}” across{' '}
              {names(theme.refs)}. {refs(theme.refs)}
            </>
          ) : (
            <>
              FESM grouped related coverage from {names(posts)}. {refs(posts)}
            </>
          )}
          {driver.length > 1 && driver.length > recent.length / 2 && (
            <>
              {' '}
              {driver[0].source} contributed {driver.length} of the {recent.length} posts in the last six
              hours. {refs(driver)}
            </>
          )}
        </p>
      </div>
      <div className="note">
        <span>What changed</span>
        <p>
          {recent.length === prior.length ? '▬' : recent.length > prior.length ? '▲' : '▼'}{' '}
          {recent.length} {recent.length === 1 ? 'post' : 'posts'} in the last six hours,{' '}
          {recent.length === prior.length ? 'unchanged' : recent.length > prior.length ? 'up' : 'down'}{' '}
          from {prior.length} in the previous six.
          {angle ? (
            <>
              {' '}
              Only the latest window mentions “{angle.phrase}”. {refs(angle.refs)}
            </>
          ) : joined.length ? (
            <>
              {' '}
              The last six hours brought coverage from {names(joined)}. {refs(joined)}
            </>
          ) : (
            <>
              {' '}
              Latest headline from {posts[0].source} at {stamp.format(posts[0].published)}.{' '}
              {refs([posts[0]])}
            </>
          )}
        </p>
      </div>
      <div className="brief-actions">
        <Share brief={group.key} title={group.name} />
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
