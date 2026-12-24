import islands from './islands.json' with { type: 'json' }
import land from './land.json' with { type: 'json' }
import type { Conversation, Snapshot, Story } from './topics.ts'
import { clamp, sphere } from './geometry.ts'

export const countries = [
  ...land.countries,
  { name: 'Hong Kong', code: 'HK', lon: 114.17, lat: 22.32 },
  { name: 'Macao', code: 'MO', lon: 113.54, lat: 22.2 },
  ...islands,
]
export const rad = Math.PI / 180
export const anchors = countries.map((c) => sphere(c.lon * rad, c.lat * rad))
const width = 360 * land.resolution,
  height = 180 * land.resolution
const grid = new Uint8Array(width * height)
let offset = 0
for (let i = 0; i < land.runs.length; i += 2) {
  const n = land.runs[i]
  grid.fill(land.runs[i + 1], offset, offset + n)
  offset += n
}
export function countryAt(u: number, v: number, z: number, yaw: number, pitch: number) {
  const d = Math.sin(pitch),
    c = Math.cos(pitch)
  const lon = Math.atan2(u, v * d + z * c) - yaw
  const lat = Math.asin(Math.min(1, Math.max(-1, z * d - v * c)))
  return landAt(lon,lat)
}
// Equal Earth (Šavrič, Patterson & Jenny). Normalize the equatorial half-width to 1.
const m = Math.sqrt(3)/2, a = 1.340264, b = -0.081106, d = 0.000893, e = 0.003796
const unit = m*a/Math.PI
function ordinate(t:number) {
  return t*(a+b*t*t+d*t**6+e*t**8)
}
function derivative(t:number) {
  return a+3*b*t*t+7*d*t**6+9*e*t**8
}
const theta = (lat:number) => Math.asin(m*Math.sin(lat))
const breadth = (t:number) => a*Math.cos(t)/derivative(t)
const pole = ordinate(Math.PI/3)
export function flatPoint(lon:number,lat:number,yaw:number,pitch:number) {
  const angle = lon * rad + yaw, t = theta(lat*rad)
  return {x:Math.atan2(Math.sin(angle),Math.cos(angle))*breadth(t)/Math.PI,
    y:(ordinate(theta(pitch))-ordinate(t))*unit,z:1}
}
// Invert once per pixel row. Outside the curved meridians the canvas stays blank.
export function flatRow(v:number,pitch:number) {
  const y = ordinate(theta(pitch))-v/unit
  if (Math.abs(y)>pole+1e-12) return
  let t = y/a
  for (let i=0;i<5;i++) t -= (ordinate(t)-y)/derivative(t)
  return {lat:Math.asin(clamp(Math.sin(t)/m,-1,1)), width:breadth(t)}
}
// Unfold a latitude row on the same screen grid as both endpoint projections.
// Scale above/below the focus independently so the central point never drifts.
export function unfoldingRow(v:number, pitch:number, mix:number) {
  const edge = (pole + Math.sign(v)*ordinate(theta(pitch))) * unit
  const y = v / (1 + (edge - 1)*mix)
  if (Math.abs(y) > 1) return
  const flat = flatRow(y*edge, pitch)
  if (!flat) return
  const span = Math.sqrt(1-y*y)
  const width = span + (flat.width-span)*mix
  const sin = Math.sin(pitch), cos = Math.cos(pitch)
  return {
    width,
    sample(u:number, yaw:number) {
      const fraction = u / width
      const x = fraction*span
      const z = Math.sqrt(Math.max(0, span*span - x*x))
      const lon = Math.atan2(x, y*sin + z*cos)
      const lat = Math.asin(clamp(z*sin-y*cos,-1,1))
      return landAt(lon + (fraction*Math.PI-lon)*mix - yaw, lat + (flat.lat-lat)*mix)
    }
  }
}
export function landAt(lon:number,lat:number) {
  return grid[
    Math.min(height - 1, Math.floor(height / 2 - (lat * land.resolution) / rad)) * width +
      (((Math.floor(width / 2 + (lon * land.resolution) / rad) % width) + width) % width)
  ]
}
// Cache sub-cell positions on the sphere. Turning east or west then only
// shifts the longitude in the source atlas, without reprojecting every sample.
const samples = 25
const units = land.resolution / rad
let footprint: {half:number; pitch:number; atlas:Float64Array} | undefined
const votes = new Uint8Array(256)
const ids = new Uint8Array(samples)
export function globeCoverage(half:number, pitch:number, yaw:number, levels:Uint8Array) {
  const side = 2*half
  if (!footprint || footprint.half !== half || footprint.pitch !== pitch) {
    const atlas = new Float64Array(side*side*samples)
    const d = Math.sin(pitch), c = Math.cos(pitch)
    for (let j=0; j<side; j++) for (let i=0; i<side; i++) {
      const centerX = (i+.5)/half-1, centerY = (j+.5)/half-1
      if (centerX*centerX+centerY*centerY > 1) continue
      let index = (j*side+i)*samples
      for (let y=-2; y<=2; y++) for (let x=-2; x<=2; x++) {
        const u = centerX+x/(5*half), v = centerY+y/(5*half)
        const z = Math.sqrt(Math.max(0, 1-u*u-v*v))
        const lat = Math.asin(clamp(z*d-v*c,-1,1))
        const row = clamp(Math.floor(height/2-lat*units),0,height-1)
        atlas[index++] = row*width + (width/2+Math.atan2(u,v*d+z*c)*units)%width
      }
    }
    footprint = {half,pitch,atlas}
  }
  const atlas = footprint.atlas
  const shift = (yaw*units)%width
  return (i:number,j:number) => {
    const start = ((j+half)*side+i+half)*samples
    let dominant = 0, landCount = 0, covered = 0, busy = 0
    for (let k=0; k<samples; k++) {
      const pos = atlas[start+k]
      const row = Math.floor(pos/width)*width
      const id = ids[k] = grid[row + Math.floor((pos-row-shift+width)%width)]
      if (!id) continue
      if (++votes[id] > votes[dominant]) dominant = id
      landCount++
      if (levels[id]) covered++
      if (levels[id] > 1) busy++
    }
    for (const id of ids) votes[id] = 0
    return {id:dominant, land:landCount/samples, covered:covered/samples, busy:busy/samples}
  }
}

export function firstPost(g: Conversation, asOf: number) {
  let first: Story | undefined
  for (const story of g.stories) {
    if (story.published <= asOf && (!first || story.published < first.published)) first = story
  }
  return first
}
export function devAuthor(p: Story) {
  return p.source === 'DEV'
    ? /^https:\/\/dev\.to\/([\w-]+)\//i.exec(p.url)?.[1].toLowerCase()
    : undefined
}
export function accountKey(p: Story) {
  const dev = devAuthor(p)
  if (dev) return dev
  if (!['GitHub', 'Hacker News', 'Lobsters'].includes(p.source)) return
  const match = /^https:\/\/(?:www\.)?github\.com\/([a-z\d][a-z\d-]{0,38})\/[\w.-]+(?:[/?#]|$)/i.exec(
    p.url,
  )
  if (
    match &&
    !/^(orgs|users|features|topics|explore|marketplace|settings|sponsors|collections|about|site)$/i.test(
      match[1],
    )
  )
    return 'gh:' + match[1].toLowerCase()
}
const publishers: Record<string, string> = {
  'YouTube News': 'GB', // BBC News channel UC16niRr50-MSBwiO3YDb3RA
  NASA: 'US',
  'BBC World': 'GB',
  'BBC Business': 'GB',
  'Guardian World': 'GB',
  'Guardian Culture': 'GB',
  'Al Jazeera': 'QA',
  'NPR Music': 'US',
  ScienceDaily: 'US',
  MarketWatch: 'US',
  Dezeen: 'GB',
  Variety: 'US',
  'CNA Asia': 'SG',
}
const outlets = new Map(
  Object.entries({
    'forbes.com': 'US',
    'nytimes.com': 'US',
    'wsj.com': 'US',
    'washingtonpost.com': 'US',
    'theatlantic.com': 'US',
    'bloomberg.com': 'US',
    'politico.com': 'US',
    'theguardian.com': 'GB',
    'bbc.com': 'GB',
    'bbc.co.uk': 'GB',
    'reuters.com': 'GB',
    'aljazeera.com': 'QA',
    'channelnewsasia.com': 'SG',
    'lemonde.fr': 'FR',
    'spiegel.de': 'DE',
    'thehindu.com': 'IN',
    'asahi.com': 'JP',
    'abc.net.au': 'AU',
    'cbc.ca': 'CA',
    'news.sky.com': 'GB',
  }),
)
export type Evidence = 'Author profile' | 'Repository owner' | 'Publisher' | 'Unknown'
export type Origin = {
  kind: Evidence
  group: Conversation
  post: Story
  basis: string
  snapshot: Snapshot
}
const keyOf = (p: Story) => p.url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')
export function origins(data: Snapshot, frames: Snapshot[] = [], start = 0) {
  const first = new Map<string, Origin>()
  const profiles = new Map<string, { code: string; basis: string }>()
  // Retain the exact snapshot for archived briefs. Later coverage must never
  // replace an earlier post just because it has more location evidence.
  for (const snapshot of [...frames, data]) {
    if (snapshot.asOf > data.asOf || snapshot.asOf < start) continue
    for (const [author, code] of Object.entries(snapshot.countries ?? {}))
      profiles.set(author, { code, basis: 'DEV profile' })
    for (const [key, value] of Object.entries(snapshot.locations ?? {})) profiles.set(key, value)
    const shared = new Map<string, Story>()
    for (const p of snapshot.shared ?? []) {
      const key = keyOf(p)
      if (p.published <= snapshot.asOf && (shared.get(key)?.published ?? Infinity) > p.published)
        shared.set(key, p)
    }
    for (const group of snapshot.discovery.groups) {
      let post = firstPost(group, snapshot.asOf)
      if (!post) continue
      if (shared.size)
        for (const story of group.stories) {
          const earlier = shared.get(keyOf(story))
          if (earlier && earlier.published < post.published) post = earlier
        }
      const previous = first.get(group.key)
      if (!previous || post.published <= previous.post.published)
        first.set(group.key, { group, post, snapshot, basis: '', kind: 'Unknown' })
    }
  }
  const byCountry = new Map<number, Origin[]>()
  const seen = new Set<string>()
  for (const item of [...first.values()].sort((a, b) => b.post.published - a.post.published)) {
    const { post } = item
    const key = keyOf(post)
    if (seen.has(key)) continue
    seen.add(key)
    const account = accountKey(post)
    const evidence = profiles.get('post:' + post.url) ?? (account ? profiles.get(account) : undefined)
    const domain = key.split('/')[0].toLowerCase()
    const linked =
      post.source === 'Hacker News' || post.source === 'Lobsters' ? outlets.get(domain) : undefined
    const code = evidence?.code ?? linked ?? publishers[post.source]
    const id = code
      ? Math.max(
          0,
          countries.findIndex((c) => c.code === code),
        )
      : 0
    item.basis = !id
      ? 'No location evidence'
      : evidence
        ? evidence.basis
        : linked
          ? 'Linked publisher · ' + domain
          : post.source === 'YouTube News'
            ? 'BBC News channel base'
            : 'Publisher base'
    if (id)
      item.kind = evidence
        ? account?.startsWith('gh:')
          ? 'Repository owner'
          : 'Author profile'
        : 'Publisher'
    if (!byCountry.has(id)) byCountry.set(id, [])
    byCountry.get(id)!.push(item)
  }
  return byCountry
}
export function profileOrigins(all: Map<number, Origin[]>) {
  const result = new Map<number, Origin[]>()
  for (const [id, list] of all) {
    const matches = list.filter((item) => item.kind === 'Author profile')
    if (matches.length) result.set(id, matches)
  }
  return result
}
export function earthCenter(earth?: ReadonlyMap<number, readonly unknown[]>) {
  let x = 0,
    y = 0,
    z = 0
  for (const id of earth?.keys() ?? []) {
    if (!id) continue
    const p = anchors[id]
    x += p.x
    y += p.y
    z += p.z
  }
  // Keep the overview near the equator even when most activity is in the north.
  // Selecting a country still centers its actual latitude.
  return Math.hypot(x, y, z) < 0.01
    ? [0.3, 0.4]
    : [Math.atan2(x, z), clamp(Math.atan2(y, Math.hypot(x, z)), -0.55, 0.55)]
}
