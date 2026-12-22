import { useState } from 'react'
import { ArrowLeft, ChevronRight, Search, Sparkles, X } from 'lucide-react'
import { topics, type Conversation, type Discovery } from './topics.ts'
import { StoryLinks } from './panels.tsx'
import { useAge } from './pulse.ts'

export function Discover({
  data,
  close,
  open,
}: {
  data: Discovery
  close: () => void
  open: (g: Conversation) => void
}) {
  const ageText = useAge()
  const [text, setText] = useState('')
  const query = text.trim().toLowerCase()
  const matches = data.groups.filter((g) =>
    [g.name, ...g.stories.flatMap((s) => [s.title, s.source])].some((s) =>
      s.toLowerCase().includes(query),
    ),
  )
  const busy = data.state === 'pending' || data.state === 'indexing'
  return (
    <section className="directory glass discoveries">
      <div className="row">
        <h2>Discovered topics</h2>
        <button className="icon" aria-label="Close discoveries" onClick={close}>
          <X />
        </button>
      </div>
      <div className="index-info">
        <Sparkles size={15} />
        {data.asOf
          ? data.scanned.toLocaleString('en-US') + ' headlines · ' + ageText(data.asOf)
          : 'Looking for related headlines…'}
      </div>
      <p>
        Grouped by meaning across the last 24 hours. Activity compares the last two hours with the two
        before them.
      </p>
      {data.state === 'delayed' && (
        <p role="status">Discovery is delayed. FESM will retry automatically.</p>
      )}
      <label className="search">
        <Search size={17} />
        <input
          placeholder="Search discoveries"
          aria-label="Search discoveries"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <div className="results">
        {matches.map((group) => (
          <button className="result discover-row" key={group.key} onClick={() => open(group)}>
            <span>
              <strong>{group.name}</strong>
              <small>
                {group.stories.length} posts · {group.publishers} publishers
              </small>
            </span>
            <span className={'trend ' + group.trend}>{group.trend}</span>
            <ChevronRight size={16} />
          </button>
        ))}
        {!matches.length && (
          <p>
            {query
              ? 'No matching topics.'
              : busy
                ? 'Analyzing recent posts…'
                : 'No groups yet. A topic needs three related headlines from at least two publishers.'}
          </p>
        )}
      </div>
    </section>
  )
}

export function ConversationDetails({
  group,
  archived,
  jumpToFirst,
  close,
  back,
  region,
}: {
  group: Conversation
  archived: boolean
  jumpToFirst?: () => void
  close: () => void
  back: () => void
  region: () => void
}) {
  const ageText = useAge()
  const platforms = new Set(group.stories.map((p) => p.source))
  return (
    <aside className="details glass conversation" aria-label="Discovered topic">
      <div className="row detail-head">
        <button className="back" onClick={back}>
          <ArrowLeft size={15} />
          Discoveries
        </button>
        <button className="icon" aria-label="Close discovery" onClick={close}>
          <X />
        </button>
      </div>
      <h2>{group.name}</h2>
      {archived && <p>This group has left the current list. Counts reflect its last appearance.</p>}
      <div className="conversation-meta">
        <span className={'trend ' + group.trend}>{group.trend}</span> {group.stories.length} posts ·{' '}
        {group.publishers} publishers
      </div>
      <div className="comparison">
        <div>
          <strong>{group.recent}</strong>Last 2 hours
        </div>
        <div>
          <strong>{group.previous}</strong>Prior 2 hours
        </div>
        <div>
          <strong>{platforms.size}</strong>
          {platforms.size === 1 ? 'Feed' : 'Feeds'}
        </div>
      </div>
      <p>
        {group.trend === 'New'
          ? 'Every match in this 24-hour sample appeared in the last two hours.'
          : group.trend === 'Rising'
            ? 'More related posts appeared in the latest two-hour window.'
            : 'These headlines describe a similar subject without a recent surge.'}{' '}
        Earliest match {ageText(group.first)}.
      </p>
      {jumpToFirst && (
        <div>
          <button className="region" onClick={jumpToFirst}>
            <ArrowLeft size={14} />
            Jump to first match in range
          </button>
        </div>
      )}
      <button className="region" onClick={region}>
        Explore {topics[group.anchor].name}
        <ChevronRight size={14} />
      </button>
      <div className="stories">
        <span className="micro">Matching posts</span>
        <StoryLinks list={group.stories} />
      </div>
    </aside>
  )
}
