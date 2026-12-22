import { useId, type ComponentProps, type ReactNode } from 'react'
export const views = ['Globe', 'Briefing', 'Topics', 'Discover', 'Emerging', 'Compare']
export function Button({
  level = 'secondary',
  className = '',
  ...props
}: ComponentProps<'button'> & { level?: 'primary' | 'secondary' | 'tertiary' }) {
  return <button className={'action ' + level + ' ' + className} {...props} />
}
export function Chip(props: ComponentProps<'button'>) {
  return <button className="chip" {...props} />
}
export const Tab = Chip
export function Link(props: ComponentProps<'a'>) {
  return <a target="_blank" rel="noreferrer" {...props} />
}
export function Disclosure({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <details>
      <summary>{title}</summary>
      {children}
    </details>
  )
}
export function Popover({ children, help = false }: { children: ReactNode; help?: boolean }) {
  const id = useId()
  return (
    <>
      <button
        className="help"
        aria-label={help ? 'How to read this' : 'Method and coverage'}
        popoverTarget={id}
      >
        {help ? '?' : 'ⓘ'}
      </button>
      <div id={id} popover="auto" className="guide">
        {children}
      </div>
    </>
  )
}
export function Tooltip({ children }: { children: ReactNode }) {
  return (
    <div role="tooltip" className="tip">
      {children}
    </div>
  )
}
const guides: Record<string, string[]> = {
  Briefing: [
    'Editions rank news by significance and include regional picks.',
    'Quick reads allow about 30 seconds per story. Extended adds more coverage.',
    'Story evolution follows reports up to the edition time.',
    'Conversations includes original posts and narrative comparisons.',
  ],
  News: [
    'News maps the reported event. Origins maps the earliest observed conversation.',
    'Deeper blue means more top stories. Orange marks multiple publishers or a WHO bulletin.',
    'Global headlines cover the world. In View follows the globe. Zoom to Country for city markers.',
    'Replay shows only regional reports collected by that time.',
  ],
  Geographic: [
    'Each conversation uses its earliest observed post across snapshots in range.',
    'Filter to author profiles to exclude repository owners and publishers. The actual posting location may differ.',
    'Deeper blue marks more mapped conversations. Orange marks rising activity.',
    'Drag to rotate, scroll to zoom or choose a country to inspect its evidence.',
  ],
  Globe: [
    'Each landmass represents a topic.',
    'Deeper blue means more activity.',
    'Orange marks significant activity. Drag to rotate and scroll to zoom.',
  ],
  Topics: [
    'Larger tiles have more posts.',
    'Stronger blues indicate faster growth.',
    'An orange triangle means activity rose. Select a tile to explore.',
  ],
  Discover: [
    'Drift visits active regions every 20 seconds.',
    'Blue intensity tracks activity.',
    'Pause to read or choose another stop.',
  ],
  Emerging: [
    'Bars count posts in two-hour windows.',
    'Orange marks strong signals on multiple feeds.',
    'Choose a row to inspect the evidence.',
  ],
  Compare: [
    'Choose two groups of feeds.',
    'Bars show the share of posts in each group.',
    'Select a topic for examples. Small samples can exaggerate differences.',
  ],
  Trace: [
    'Each lane represents a feed.',
    'Orange marks its first post.',
    'Drag the line or play the spread to follow the conversation.',
  ],
}
export function Help({ view }: { view: string }) {
  return (
    <Popover help>
      <strong>How to read this</strong>
      {guides[view].map((s) => (
        <p key={s}>{s}</p>
      ))}
    </Popover>
  )
}
