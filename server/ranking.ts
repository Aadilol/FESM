import { aroundTheWeb, topics, type Cluster, type Story } from '../src/topics.ts'
import { headlineQuality, likelyNonEnglish } from '../src/headline.ts'
import { reportKey } from '../src/news.ts'
import type { Post } from './feeds.ts'

const patterns: Record<string, RegExp> = {
  'Conflict & diplomacy':
    /\b(ceasefires?|air[ -]?strikes?|missile strikes?|peace talks|trade truces?|diplomac\w*|embargoes?|sanctions?|armed forces|offensives?|invasions?|military|border clashes?|hostage\w*|hezbollah|cross-border tensions|rocket attacks?|troops?|foreign minister\w*|armed conflict)\b/gi,
  'Public affairs':
    /\b(elections?|presidential|parliament\w*|impeach\w*|senate|government\w*|prime minister\w*|mayors?|protests?|legislat\w*|democracy|corruption|policy makers|white house|supreme court|lawmakers?|judges?|deport\w*|passport\w*|labor unions?|public housing)\b/gi,
  Health:
    /\b(healthcare|public health|mental health|hospitals?|vaccin\w*|cancer|outbreak\w*|ebola|clinical trials?|medicines?|surgery|disease\w*|doctors?|patients?|prosthetics|tuberculosis|antibiotic\w*|healthy aging|nutrition|diabetes|heart disease|medical research|hospitalizations?|health care)\b/gi,
  Sport:
    /\b(football|soccer|cricket|rugby|basketball|baseball|tennis|olympic\w*|premier league|world cup|nba|fifa|grand slam|formula (one|1)|touchdown\w*)\b/gi,
  'Science & discoveries':
    /\b(archaeolog\w*|paleontolog\w*|fossils?|excavation\w*|dinosaurs?|animal behavior|ancient species|new species|genetic\w*|genome\w*|microb\w*|biodiversity|ecology|wildlife|scientists? discover\w*|neuroscience|biolog\w*|chemistry)\b/gi,
  Space:
    /\b(nasa|spaceflight|astro-ph|cosmos|telescope|astronom\w+|stars?|solar system|planet\w*|moons?|spacecraft|lunar|mars|galax\w+|orbit\w*|astronauts?|asteroids?|artemis|satellite\w*)\b/gi,
  'Energy & climate':
    /\b(physics\.ao-ph|climate|energy|solar power|wind power|greenhouse|batter\w+|warming|electricity|emissions?|renewable|atmospheric|carbon|flood\w*|severe weather|el ni[ñn]o|ocean\w*)\b/gi,
  Robotics: /\b(cs\.RO|robot\w*|drone\w*|humanoid\w*|autonomous driving|locomotion)\b/gi,
  'Computer vision':
    /\b(cs\.CV|computer vision|image generation|image segmentation|video generation|object detection|visual reasoning|diffusion model\w*|vision-language|3d reconstruction)\b/gi,
  Physics: /\b(physics|nuclear|quantum|relativity|photons?|black holes?|gravity|superconduct\w+|neutrino\w*)\b/gi,
  Security:
    /\b(cybersecurity|information security|application security|security patches?|privacy|phishing|malware|hackers?|breach|vulnerabilit\w*|authentication|password\w*|encryption|oauth|auth|access controls?|authori[sz]ation|exploit mitigation|ransomware|cve)\b/gi,
  Hardware:
    /\b(arm64|silicon|cpu\w*|gpu\w*|hardware|semiconductors?|chips?|ram|raspberry pi|arduino|fpga|esp32|nvidia|laptops?|smartphones?|iphone\w*|wearables?)\b/gi,
  'Data & databases':
    /\b(sql\w*|database\w*|postgres\w*|mysql|mongodb|data science|datascience|data engineering|dataengineering|data pipelines?|analytics|vector search|redis|duckdb)\b/gi,
  Networks: /\b(network\w*|wi-fi|wifi|tcp|dns|broadband|vpn|5g|internet|ipv6|bandwidth|bluetooth)\b/gi,
  'Games & media':
    /\b(game\w*|gaming|movies?|music|animation|video games?|podcast\w*|film\w*|spotify|steam|godot)\b/gi,
  Design: /\b(design\w*|ui|ux|fonts?|typography|accessibility|figma|illustration|art|graphics)\b/gi,
  'Work & careers':
    /\b(career\w*|jobs?|hiring|interview\w*|salary|remote work|productivity|layoffs?|workplace|internship\w*)\b/gi,
  Business:
    /\b(startup\w*|business\w*|e-?commerce|checkout|subscriptions?|trade deals?|founder\w*|econom\w*|funding|finance|saas|pricing|invest\w*|revenue|markets?|stocks?)\b/gi,
  'AI & agents':
    /\b(ai|artificial intelligence|ai agents?|coding agents?|agentic|llms?|gpt\w*|machine learning|machinelearning|openai|chatgpt|claude|anthropic|gemini|transformer\w*|deep learning|copilot|codex|rag|prompt\w*|mcp|grok|neural|inference)\b/gi,
  'Web development':
    /\b(webdev|web development|browser\w*|frontend|front-end|react\w*|javascript|css|html|nextjs|next\.js|vue\w*|angular|nodejs|node\.js|websites?|web apps?|svelte)\b/gi,
  'Cloud & systems':
    /\b(cloud|cloudnative|devops|docker|containers?|linux|windows|unix|aws|azure|kubernetes|k8s|serverless|deployments?|infrastructure|load balanc\w*|virtual machines?|observability|self-host\w*|cloudflare\w*|microservices|backend|distributed|macos|sre)\b/gi,
  'Open source':
    /\b(open.source|opensource|github|gitlab|foss|open hardware|open data|open weights)\b/gi,
  'Developer tools':
    /\b(cli|ide|vscode|git|developer tools|devtools|sdk|api\w*|terminal|debug\w*|testing|unit tests?|integration tests?|test suites?|automation|workflow\w*|neovim|vim|compiler\w*|developer tooling|tracing|profiling|code reviews?|lint\w*|static analysis|build systems?)\b/gi,
  Programming:
    /\b(programming|cod(e|ing)|bytecode|interpreters?|software|developer\w*|python|rust|golang|java|swift|php|ruby|typescript|cpp|kotlin|algorithm\w*|function\w*|framework\w*|libraries|compiler|dotnet|tutorial)\b/gi,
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

const ids = new Map(topics.map((topic, id) => [topic.name, id]))
const newsSources = new Set(['BBC World', 'Guardian World', 'Al Jazeera', 'CNA Asia', 'YouTube News'])
const editorialTopics = new Set(['Conflict & diplomacy', 'Public affairs', 'Health', 'Sport', 'Science & discoveries', 'Energy & climate'])
const feedTopics: Partial<Record<Post['source'], string>> = {
  Dezeen: 'Design', 'BBC Business': 'Business', MarketWatch: 'Business',
  'Guardian Culture': 'Games & media', 'NPR Music': 'Games & media', Variety: 'Games & media',
  ScienceDaily: 'Science & discoveries', 'YouTube Science': 'Science & discoveries',
}
const devTags: Record<string, string> = {
  ai: 'AI & agents', llm: 'AI & agents', machinelearning: 'AI & agents',
  webdev: 'Web development', javascript: 'Web development', frontend: 'Web development',
  devops: 'Cloud & systems', selfhosted: 'Cloud & systems', kubernetes: 'Cloud & systems',
  security: 'Security', cybersecurity: 'Security', zoomeye: 'Security',
  python: 'Programming', programming: 'Programming', android: 'Programming',
  gamedev: 'Games & media', database: 'Data & databases', sql: 'Data & databases',
  testing: 'Developer tools', debugging: 'Developer tools', automation: 'Developer tools',
  opensource: 'Open source', hardware: 'Hardware', manufacturing: 'Hardware',
  productivity: 'Work & careers', career: 'Work & careers', ecommerce: 'Business',
  smallbusiness: 'Business', marketing: 'Business', saas: 'Business', startup: 'Business',
}
const specificDevTags = new Set([
  'webdev', 'javascript', 'frontend', 'devops', 'selfhosted', 'kubernetes',
  'security', 'cybersecurity', 'zoomeye', 'python', 'android', 'gamedev',
  'database', 'sql', 'debugging', 'opensource', 'hardware', 'ecommerce', 'machinelearning', 'llm',
])
const arxivTags: Record<string, string> = {
  'astro-ph': 'Space', 'cs.CV': 'Computer vision', 'cs.RO': 'Robotics',
  'physics.ao-ph': 'Energy & climate', 'quant-ph': 'Physics', 'cs.AI': 'AI & agents',
  'cs.LG': 'AI & agents', 'cs.CR': 'Security', 'cs.DB': 'Data & databases',
  'cs.NI': 'Networks', 'cs.PL': 'Programming', 'q-bio': 'Science & discoveries',
}

export function classify(post: Post) {
  if (post.source === 'NASA') {
    if (/tilt-wing|flight test|wind tunnel/i.test(post.title)) return ids.get('Hardware')!
    return ids.get('Space')!
  }
  if (post.source === 'arXiv') {
    const tag = post.tags.split(' ')[0]
    const primary = arxivTags[tag] ?? arxivTags[tag.split('.')[0]]
    if (primary) return ids.get(primary)!
  }
  const fallback = feedTopics[post.source]
  const trusted = new Map<string, number>()
  const specific = new Set<string>()
  if (post.source === 'DEV') for (const tag of new Set(post.tags.toLowerCase().split(/\s+/))) {
    const category = devTags[tag]
    if (!category) continue
    trusted.set(category, (trusted.get(category) ?? 0) + 1)
    if (specificDevTags.has(tag)) specific.add(category)
  }
  const title = post.title
  let best = fallback ? ids.get(fallback)! : aroundTheWeb
  let score = fallback ? 2 : 1
  for (const { id, re } of rules) {
    const name = topics[id].name
    const hits = new Set(title.match(re)?.map(match => match.toLowerCase()))
    // Technical phrases can be incidental in reporting, so prioritize the event subject.
    const newsWeight = newsSources.has(post.source) && editorialTopics.has(name) ? 2 : 0
    const tieBreaker = trusted.has(name) ? 1 : 0
    const value = hits.size ? hits.size * 3 + newsWeight + tieBreaker : 0
    if (value > score) {
      best = id
      score = value
    }
  }
  if (best === aroundTheWeb && trusted.size && !likelyNonEnglish(title)) {
    const [[name, votes], next] = [...trusted].sort((a, b) => b[1] - a[1])
    const technicalContext = /\b(build\w*|debug\w*|test\w*|creat\w*|model\w*|api|tech\w*|source|web|code\w*|app\w*|data|deploy\w*|automati\w*|tools?|benchmarks?|integrat\w*|workflow\w*|proxy|servers?|storag\w*|config\w*|architecture|systems?|function\w*|platform\w*|design\w*|checkout|access|security|performance|browser\w*|install\w*|using|latency)\b/i
    if ((!next || votes > next[1]) && (votes > 1 || specific.has(name) || technicalContext.test(title))) return ids.get(name)!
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
    const key = reportKey(post.url).replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')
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
    if (stories.length < 24) {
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
    for (const bucket of samples[g.id].values()) {
      const priority = new Map(bucket.map(post => [post, post.published + headlineQuality(post) * 8 * HOUR]))
      bucket.sort((a, b) => priority.get(b)! - priority.get(a)!)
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
