import { useId, type ComponentProps, type ReactNode } from 'react'
export const views = ['Globe', 'Briefing', 'Topics', 'Emerging']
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
  Conversations: [
    'A conversation is a group of posts about the same topic or event. FESM groups at least two distinct posts from the past 24 hours, even when their authors aren’t replying to each other.',
    'Up to ten conversations are ranked by activity and diversity across feeds.',
    'Recent activity compares the last six hours with the six hours before them.',
    'Trace Origin shows when each feed first covered the conversation.',
  ],
  Briefing: [
    'Editions rank news by significance and include regional picks.',
    'Quick reads allow about 30 seconds per story. Extended adds more coverage.',
    'Story evolution follows reports up to the edition time.',
    'Conversations includes original posts and narrative comparisons.',
  ],
  News: [
    'Globe shows a rotating Earth. Map uses the Equal Earth projection.',
    'Deeper blue means more top stories. Orange marks multiple publishers or a WHO bulletin.',
    'Choose regions and subregions in Filters. Zoom to Country or choose a mapped city.',
    'Replay shows only regional reports collected by that time.',
  ],
  Globe: [
    'Each landmass represents a topic.',
    'Deeper blue means more activity.',
    'Orange marks significant activity. Drag to rotate and scroll to zoom.',
  ],
  Topics: [
    'Larger tiles have more posts or regional reports.',
    'Darker blue in light mode and lighter blue in dark mode indicate growth.',
    'Orange marks growth. Open a tile on the globe or compare feed groups.',
  ],

  Emerging: [
    'News tracks new publishers over three hours. Conversations track posts over two.',
    'Orange marks strong growth with wider coverage.',
    'The bars show each signal’s activity over 24 hours. The rightmost bar is the latest window.',
    'Choose a row to inspect the evidence.'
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
