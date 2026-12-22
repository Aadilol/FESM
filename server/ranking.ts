import { topics, type Cluster, type Story } from '../src/topics.ts'
import type { Post } from './feeds.ts'

const patterns: Record<string, RegExp> = {
  Space:
    /\b(nasa|spaceflight|astro-ph|cosmos|telescope|astronom\w+|stars?|solar system|planet\w*|moons?|spacecraft|lunar|mars|galax\w+|orbit\w*|astronauts?|asteroids?|artemis|satellite\w*)\b/gi,
  'Energy & climate':
    /\b(physics\.ao-ph|climate|energy|solar power|wind power|greenhouse|batter\w+|warming|electricity|emissions?|renewable|atmospheric|carbon|ocean\w*)\b/gi,
  Robotics: /\b(cs\.RO|robot\w*|drone\w*|humanoid\w*|autonomous driving|locomotion)\b/gi,
  'Computer vision':
    /\b(cs\.CV|computer vision|image generation|image segmentation|video generation|object detection|visual reasoning|diffusion model\w*|vision-language|3d reconstruction)\b/gi,
  Physics: /\b(physics|nuclear|quantum|relativity|photons?|gravity|superconduct\w+|neutrino\w*)\b/gi,
  Security:
    /\b(security|cybersecurity|privacy|phishing|malware|hackers?|breach|vulnerabilit\w*|authentication|password\w*|encryption|oauth|auth|ransomware|cve)\b/gi,
  Hardware:
    /\b(arm64|silicon|cpu\w*|gpu\w*|hardware|semiconductors?|chips?|ram|raspberry pi|arduino|fpga|esp32|nvidia|laptops?)\b/gi,
  'Data & databases':
    /\b(sql\w*|database\w*|postgres\w*|mysql|mongodb|data science|datascience|data engineering|dataengineering|data pipelines?|analytics|vector search|redis|duckdb)\b/gi,
  Networks: /\b(network\w*|wi-fi|wifi|tcp|dns|broadband|vpn|5g|internet|ipv6|bandwidth|bluetooth)\b/gi,
  'Games & media':
    /\b(game\w*|gaming|movies?|music|video|audio|sound|youtube|podcast\w*|film\w*|spotify|steam|godot)\b/gi,
  Design: /\b(design\w*|ui|ux|fonts?|typography|accessibility|figma|illustration|art|graphics)\b/gi,
  'Work & careers':
    /\b(career\w*|jobs?|hiring|interview\w*|salary|remote work|productivity|layoffs?|workplace|internship\w*)\b/gi,
  Business:
    /\b(startup\w*|business\w*|founder\w*|econom\w*|funding|finance|saas|pricing|invest\w*|revenue|markets?|stocks?)\b/gi,
  'AI & agents':
    /\b(ai|artificial intelligence|agents?|agentic|llms?|gpt\w*|machine learning|machinelearning|openai|chatgpt|claude|anthropic|gemini|transformer\w*|deep learning|copilot|codex|rag|prompt\w*|mcp|grok|neural|inference)\b/gi,
  'Web development':
    /\b(webdev|web development|browser\w*|frontend|front-end|react\w*|javascript|css|html|nextjs|next\.js|vue\w*|angular|nodejs|node\.js|websites?|web apps?|svelte)\b/gi,
  'Cloud & systems':
    /\b(cloud|cloudnative|devops|docker|containers?|linux|windows|unix|aws|azure|kubernetes|k8s|serverless|deployment|infrastructure|microservices|backend|distributed|macos|sre)\b/gi,
  'Open source':
    /\b(open.source|opensource|github|gitlab|foss|open hardware|open data|open weights)\b/gi,
  'Developer tools':
    /\b(cli|ide|vscode|git|developer tools|devtools|sdk|api\w*|terminal|debug\w*|testing|test\w*|automation|workflow\w*|neovim|vim|compiler\w*|tools?)\b/gi,
  Programming:
    /\b(programming|cod(e|ing)|software|developer\w*|python|go|rust|golang|java|swift|php|ruby|typescript|cpp|kotlin|algorithm\w*|function\w*|framework\w*|libraries|compiler|dotnet|tutorial)\b/gi,
}
const rules = Object.entries(patterns).map(([name, re]) => ({
  id: topics.findIndex((t) => t.name === name),
  re,
}))

const featured: Record<string, string> = {
  'AI & agents': 'Hacker News',
  Space: 'NASA',
  'Web development': 'DEV',
  'Open source': 'GitHub',
  'Computer vision': 'arXiv',
  Robotics: 'arXiv',
}

export function classify(post: Post) {
  if (post.source === 'NASA' && /tilt-wing|flight test|wind tunnel/i.test(post.title))
    return topics.findIndex((t) => t.name === 'Hardware')
  if (/\b(football|soccer|basketball|sports)\b/i.test(post.tags))
    return topics.findIndex((t) => t.name === 'Games & media')
  if (post.source === 'arXiv') {
    const label: Record<string, string> = {
      'astro-ph.EP': 'Space',
      'cs.CV': 'Computer vision',
      'cs.RO': 'Robotics',
      'physics.ao-ph': 'Energy & climate',
    }
    const category = label[post.tags.split(' ')[0]]
    if (category) return topics.findIndex((t) => t.name === category)
  }
  // Only a direct title match or corroborating tags justify a specific continent.
  let best = topics.length - 1
  if (post.source === 'Dezeen') best = topics.findIndex((t) => t.name === 'Design')
  if (post.source === 'BBC Business' || post.source === 'MarketWatch')
    best = topics.findIndex((t) => t.name === 'Business')
  if (post.source === 'Guardian Culture' || post.source === 'NPR Music' || post.source === 'Variety')
    best = topics.findIndex((t) => t.name === 'Games & media')
  let score = 1
  if (post.source === 'NASA' && /APOD|space|orbit|astronom/i.test(post.title))
    return topics.findIndex((t) => t.name === 'Space')
  if (post.source === 'GitHub' && /open.source|oss|foss/i.test(post.tags))
    best = topics.findIndex((t) => t.name === 'Open source')
  for (const { id, re } of rules) {
    const value = (post.title.match(re)?.length ?? 0) * 3 + (post.tags.match(re)?.length ?? 0)
    if (value > score) {
      best = id
      score = value
    }
  }
  return best
}

export const HOUR = 3600000
export const retention = 168 * HOUR

export function* uniquePosts(posts: Post[], now: number) {
  const seenUrls = new Set<string>(),
    seenTitles = new Set<string>()
  for (const post of [...posts].sort((a, b) => b.published - a.published)) {
    if (
      post.source === 'GitHub' &&
      /cheat|aimbot|bhop|esp hack|crack(ed)?\b|free.download|wallet.generator|keygen|\.github\b|activator|unlocker|mod menu|pirat|stealer/i.test(
        post.title,
      )
    )
      continue
    const letters = post.title.match(/\p{L}/gu)?.length ?? 0
    if (
      (post.title.match(/[a-z]/gi)?.length ?? 0) < letters * 0.7 ||
      /\b(?:buy now|coupon code|promo code|online casino|betting tips|payday loans?|free shipping|kms activator|rice cooker sale)\b/i.test(
        post.title,
      )
    )
      continue
    const age = now - post.published
    const title = post.title.toLowerCase().replace(/\s+/g, ' ').trim()
    const key = post.url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')
    if (age < 0 || age >= retention || seenUrls.has(key) || seenTitles.has(title)) continue
    seenUrls.add(key)
    seenTitles.add(title)
    yield post
  }
}

export function rank(posts: Post[], now: number): Cluster[] {
  const groups: Cluster[] = topics.map((_, id) => ({
    id,
    count: 0,
    history: Array(24).fill(0),
    change: null,
    score: 0,
    stories: [],
    sources: [],
  }))
  const samples = groups.map(() => new Map<string, Story[]>())
  for (const post of uniquePosts(posts, now)) {
    const age = now - post.published
    const id = classify(post),
      group = groups[id]
    group.count++
    const hour = Math.floor(age / HOUR)
    if (hour >= 24 && hour < 48) group.previousDay = (group.previousDay ?? 0) + 1
    if (hour < 24) group.previousDay ??= 0
    if (hour < 24) group.history[23 - hour]++
    const bucket = samples[id]
    if (!bucket.has(post.source)) {
      bucket.set(post.source, [])
      group.sources.push(post.source)
    }
    const stories = bucket.get(post.source)!
    if (stories.length < 8) {
      const { tags, ...story } = post
      stories.push(story)
    }
  }
  for (const g of groups) {
    const current = g.history[23],
      previous = g.history[22]
    g.change = previous > 0 ? Math.round(((current - previous) * 100) / previous) : null
    // Rank by recent posting volume, positive momentum and breadth of coverage.
    g.score =
      current +
      Math.max(0, current - previous) * 0.75 +
      g.history.reduce((a, b) => a + b, 0) / 24 +
      Math.log1p(g.count) * 0.35 +
      g.sources.length * 0.5
    // Lead with a recent, on-topic headline. Retain the timestamps for every source.
    const re = patterns[topics[g.id].name]
    if (re)
      for (const bucket of samples[g.id].values()) {
        const relevance = (p: Story) =>
          p.published + (p.title.match(re) ? HOUR : 0) + (p.title.length <= 90 ? HOUR / 3 : 0)
        bucket.sort((a, b) => relevance(b) - relevance(a))
      }
    const buckets = [...samples[g.id].values()].sort(
      (a, b) =>
        Number(b[0].source === featured[topics[g.id].name]) -
        Number(a[0].source === featured[topics[g.id].name]),
    )
    for (let i = 0; i < 8; i++) for (const bucket of buckets) if (bucket[i]) g.stories.push(bucket[i])
  }
  return groups
}
