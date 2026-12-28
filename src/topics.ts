export const platforms = [
  'Hacker News',
  'DEV',
  'NASA',
  'arXiv',
  'GitHub',
  'BBC World',
  'BBC Business',
  'Guardian Culture',
  'Guardian World',
  'Al Jazeera',
  'ScienceDaily',
  'NPR Music',
  'Mastodon',
  'Bluesky',
  'YouTube Science',
  'MarketWatch',
  'Dezeen',
  'Lobsters',
  'Variety',
  'CNA Asia',
  'YouTube News',
] as const
export type Platform = (typeof platforms)[number]

function topic(name: string, category: string, lon: number, lat: number) {
  return { name, category, lon: (lon * Math.PI) / 180, lat: (lat * Math.PI) / 180 }
}

export const topics = [
  topic('AI & agents', 'Computing', -37, 25),
  topic('Space', 'Science', 34, 33),
  topic('Web development', 'Software', -46, -22),
  topic('Open source', 'Software', 31, -28),
  topic('Robotics', 'Science', -4, 51),
  topic('Computer vision', 'Computing', 5, 1),
  topic('Developer tools', 'Software', -79, -8),
  topic('Energy & climate', 'Science', 71, -5),
  topic('Design', 'Culture', -12, -56),
  topic('Physics', 'Science', 92, 41),
  topic('Games & media', 'Culture', 104, -39),
  topic('Hardware', 'Computing', 140, 22),
  topic('Business', 'Society', 162, -22),
  topic('Cloud & systems', 'Infrastructure', -143, -31),
  topic('Security', 'Infrastructure', -128, 18),
  topic('Data & databases', 'Computing', -83, 45),
  topic('Programming', 'Software', -95, -51),
  topic('Work & careers', 'Society', 163, -60),
  topic('Networks', 'Infrastructure', -169, 58),
  topic('Around the web', 'Society', 133, -5),
  topic('Conflict & diplomacy', 'Society', 122, 53),
  topic('Public affairs', 'Society', 172, 29),
  topic('Health', 'Science', 51, -43),
  topic('Sport', 'Culture', 143, -66),
  topic('Science & discoveries', 'Science', 58, 61),
]

export const aroundTheWeb = topics.findIndex(topic => topic.name === 'Around the web')

export interface Story {
  source: Platform
  title: string
  url: string
  published: number
  image?: string
  discussion?: string
}

export interface Cluster {
  id: number
  previousDay?:number
  count: number
  history: number[]
  change: number | null
  score: number
  stories: Story[]
  sources: Platform[]
}
export interface FeedStatus {
  name: Platform
  lastSuccess: number | null
  nextCheck: number
  error: string | null
  count: number
}
export interface Snapshot {
  health?: import('./health.ts').Health
  news?: import('./news.ts').NewsReport[]
  locations?: Record<string, { code: string; basis: string }>
  countries?: Record<string, string>
  coverage?: import('./communities.ts').Coverage[]
  excerpts?: Record<string, string>
  shared?: Story[]
  media?: Record<string, string>
  asOf: number
  feeds: FeedStatus[]
  clusters: Cluster[]
  discovery: Discovery
}

export interface Discovery {
  mix?: Record<string, number>
  asOf: number
  scanned: number
  groups: Conversation[]
  state: 'pending' | 'indexing' | 'ready' | 'delayed'
}

export interface Conversation {
  relatedEvents?: string[]
  // Older semantic matches outside the displayed, capped group, in two-hour buckets.
  background?: number[]
  key: string
  name: string
  anchor: number
  trend: 'New' | 'Rising' | 'Active'
  recent: number
  previous: number
  publishers: number
  first: number
  stories: Story[]
}
