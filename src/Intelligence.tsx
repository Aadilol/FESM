import { Tab } from './UI.tsx'

export const views = ['Overview','Timeline','Perspectives','Coverage','Spread'] as const
export type IntelligenceView = typeof views[number]

export function IntelligenceTabs({view, change, available = views}: {
  view: IntelligenceView
  change: (value: IntelligenceView) => void
  available?: readonly IntelligenceView[]
}) {
  return <div className="story-detail-tabs" role="group" aria-label="Story view">
    {available.map(name => <Tab key={name} aria-pressed={view === name} onClick={() => change(name)}>{name}</Tab>)}
  </div>
}
