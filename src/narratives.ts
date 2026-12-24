import { publisher } from './origin.ts'
import type { Story as FeedStory } from './topics.ts'
export type Story = Omit<FeedStory, 'source'> & { source:string }

// These are cues in the text, never a stance attributed to the audience.
const lenses = [
  [
    'Policy',
    /\b(?:senate|congress|laws?|regulat\w*|bills?|courts?|votes?|bans?|government|policy|export.controls?|sanctions?)\b/i,
  ],
  [
    'Money',
    /\b(?:costs?|pric\w+|profit\w*|invoice\w*|tax\w*|budgets?|funding|revenue|billion|million|tariffs?|invest\w*|pay|cheapest)\b/i,
  ],
  [
    'Safety',
    /\b(?:risk\w*|safe\w*|unsafe|danger\w*|harm\w*|attack\w*|breach\w*|security|vulnerab\w*|threats?|privacy)\b/i,
  ],
  [
    'Human impact',
    /\b(?:injur\w+|deaths?|killed|casualties|families|patients?|workers?|jobs?|children|students?|supporters?|residents?|employees?)\b/i,
  ],
  [
    'Conflict',
    /\b(?:protests?|clashes|violence|violent|war|fighting|strikes?|troops|shooting|demonstrations?)\b/i,
  ],
  [
    'Accountability',
    /\b(?:scandal|backlash|critici\w+|investigat\w+|blame\w*|subpoenas?|audit\w*|condemns?|accus\w+|lawsuit\w*)\b/i,
  ],
  [
    'Evidence',
    /\b(?:study|data|quantum|research\w*|findings|trials?|results?|tests?|testing|benchmarks?|measur\w*|evidence|experiment\w*)\b/i,
  ],
  [
    'Practice',
    /\b(?:how to|guide|building|built|implement\w*|tutorial|setup|deploy\w*|workflow\w*|debug\w*|lessons?|tools?)\b/i,
  ],
  ['Release', /\b(?:launch\w*|releases?|unveil\w*|introduc\w*|announc\w*|rolls out)\b/i],
] as const
const words = (s: string) => s.toLowerCase().match(/[\p{L}\d]+/gu) ?? []
const ignore = new Set(
  words(
    'the for its how this that from when over and says about with after are was why where should could will more into have what does they their you your who our amid than new not now can may has all out also but just use using first would',
  ),
)
function terms(s: string) {
  return new Set(
    words(s).filter(
      (w) =>
        !ignore.has(w) && (/^[a-z]{4,}$/.test(w) || ['ai', 'llm', 'gpu', 'api', 'nasa'].includes(w)),
    ),
  )
}

// Match the entire subject and object. A common noun or opposite sentiment
// alone cannot establish that two headlines address the same proposition.
const predicates: Record<string, [string, number]> = {
  approves: ['passage', 1],
  backs: ['support', 1],
  supports: ['support', 1],
  opposes: ['support', -1],
  passes: ['passage', 1],
  rejects: ['passage', -1],
  increases: ['change', 1],
  raises: ['change', 1],
  cuts: ['change', -1],
  reduces: ['change', -1],
  lowers: ['change', -1],
  improves: ['quality', 1],
  worsens: ['quality', -1],
  confirms: ['confirmation', 1],
  denies: ['confirmation', -1],
  launches: ['launch', 1],
  announces: ['announcement', 1],
  releases: ['release', 1],
  is: ['is', 1],
  are: ['are', 1],
  can: ['can', 1],
  will: ['will', 1],
}
function claim(title: string) {
  const text = title
    .toLowerCase()
    .replace(/[.!\s]+$/, '')
    .replace(/’/g, "'")
    .replace(/\b(can't|cannot)\b/g, 'can not')
    .replace(/\bwon't\b/g, 'will not')
    .replace(/\b(is|are|does|do)n't\b/g, '$1 not')
  if (
    /[?:;,“”"]|\b(if|whether|reportedly|may|could|might|about|after|before|amid|despite|says?|claims?|warns?|according|allegedly|but|never|without|no|only|yet|why|how|unlikely|expected|likely|and|or)\b/.test(
      text,
    )
  )
    return
  const parts = text.split(/\s+/)
  const i = parts.findIndex((w) => Object.hasOwn(predicates, w) || w === 'does' || w === 'do')
  if (i < 1 || i > 7) return
  const aux = ['does', 'do'].includes(parts[i])
  const neg = parts[i + 1] === 'not'
  const base = parts[i + (neg ? 2 : 1)]
  const verb = aux ? (base === 'pass' ? 'passes' : base === 'deny' ? 'denies' : base + 's') : parts[i]
  if (!Object.hasOwn(predicates, verb)) return
  const [action, direction] = predicates[verb]
  const subject = parts.slice(0, i).join(' ').replace(/^the /, '')
  const object = parts
    .slice(i + 1 + Number(aux) + Number(neg))
    .join(' ')
    .replace(/^the /, '')
  if (
    !object ||
    /\bnot\b/.test(subject + ' ' + object) ||
    /^(it|they|he|she|we|this|that|i)$/.test(subject)
  )
    return
  // "does not increase" does not mean "reduces".
  const opposite: Record<string, string> = {
    unsafe: 'safe',
    illegal: 'legal',
    ineffective: 'effective',
    unreliable: 'reliable',
    impossible: 'possible',
    false: 'true',
    inaccurate: 'accurate',
  }
  const inverse = ['is', 'are'].includes(verb) && Object.hasOwn(opposite, object)
  return {
    key: [subject, action, inverse ? opposite[object] : object].join('|'),
    verb,
    neg: inverse ? !neg : neg,
    direction,
    subject,
    object,
  }
}
// A shared event is weaker evidence than two matching propositions.
// Keep the actor and action verb, require an object phrase, and never
// infer opposition from shortened headlines.
function event(title: string) {
  if (
    /[?]|\b(not|never|rumou?rs?|allegedly|denies|reportedly|might|may|could|if|claims?|no)\b/i.test(
      title,
    )
  )
    return
  const core = title.split(/\s+(?:amid|after|despite|during)\s+/i)[0]
  const parsed = claim(core)
  if (
    !parsed ||
    parsed.neg ||
    ![
      'passes',
      'approves',
      'rejects',
      'increases',
      'raises',
      'reduces',
      'cuts',
      'supports',
      'opposes',
      'launches',
      'announces',
      'releases',
    ].includes(parsed.verb)
  )
    return
  const tokens = words(parsed.object).map((w) => (w.length > 4 ? w.replace(/s$/, '') : w))
  const phrases = tokens
    .slice(1)
    .flatMap((w, i) => (ignore.has(w) || ignore.has(tokens[i]) ? [] : [tokens[i] + ' ' + w]))
  return { action: parsed.subject + ' ' + parsed.verb, phrases }
}
function describe(post: Story) {
  const cues = lenses.flatMap(([label, re]) => {
    const word = post.title.match(re)?.[0]
    return word ? [{ label, word }] : []
  })
  return {
    post,
    cues,
    terms: terms(post.title),
    publisher: publisher(post),
    claim: claim(post.title),
    event: event(post.title),
  }
}
type Entry = ReturnType<typeof describe>
function distinct(a: Entry, b: Entry) {
  return a.post.source !== b.post.source && a.publisher !== b.publisher
}
function overlap(a: Entry, b: Entry) {
  return [...a.terms].filter((w) => b.terms.has(w))
}
export function narratives(posts: Story[], asOf: number) {
  const urls = new Set<string>(),
    titles = new Set<string>()
  const entries = posts
    .filter((p) => p.published <= asOf)
    .sort((a, b) => a.published - b.published)
    .filter((p) => {
      const parsed = new URL(p.url)
      for (const key of [...parsed.searchParams.keys()])
        if (/^(utm_|at_|fbclid|gclid)/i.test(key)) parsed.searchParams.delete(key)
      parsed.searchParams.sort()
      const url =
        parsed.hostname.replace(/^www\./, '') + parsed.pathname.replace(/\/$/, '') + parsed.search
      const title = words(p.title).join(' ')
      if (urls.has(url) || titles.has(title)) return false
      urls.add(url)
      titles.add(title)
      return true
    })
    .map(describe)
  const feeds = [...new Set(entries.map((e) => e.post.source))]
  const pairs: {
    a: Entry
    b: Entry
    shared: string[]
    kind: 'agreement' | 'opposition' | 'overlap' | 'event'
  }[] = []
  for (const [i, a] of entries.entries())
    for (const b of entries.slice(i + 1)) {
      if (!distinct(a, b)) continue
      const shared = overlap(a, b)
      const x = a.claim,
        y = b.claim
      if (x && y && x.key === y.key) {
        if (
          (x.verb === y.verb && x.neg !== y.neg) ||
          (!x.neg && !y.neg && x.direction !== y.direction)
        ) {
          pairs.push({ a, b, shared, kind: 'opposition' })
          continue
        }
        if (x.neg === y.neg && x.direction === y.direction) {
          pairs.push({ a, b, shared, kind: 'agreement' })
          continue
        }
      }
      if (
        a.event &&
        a.event.action === b.event?.action &&
        a.event.phrases.some((p) => b.event!.phrases.includes(p))
      ) {
        pairs.push({ a, b, shared, kind: 'event' })
        continue
      }
      if (shared.length) pairs.push({ a, b, shared, kind: 'overlap' })
    }
  const agreement = pairs.find((p) => p.kind === 'agreement')
  const sharedEvent = pairs.find((p) => p.kind === 'event')
  const opposition = pairs.find((p) => p.kind === 'opposition')
  const common = pairs
    .filter((p) => p.kind === 'overlap')
    .sort((a, b) => b.shared.length - a.shared.length)[0]
  const profiles = feeds.map((feed) => {
    const rows = entries.filter((e) => e.post.source === feed)
    const counts = lenses
      .map(([label]) => {
        const matches = rows.filter((r) => r.cues.some((c) => c.label === label))
        return { label, count: matches.length, example: matches[0]?.post }
      })
      .filter((c) => c.count)
      .sort((a, b) => b.count - a.count)
    return { feed, total: rows.length, counts }
  })
  const seen = new Set<string>()
  const path = entries.map((e) => {
    const fresh = e.cues.filter((c) => !seen.has(c.label))
    e.cues.forEach((c) => seen.add(c.label))
    return { ...e, fresh }
  })
  const shifts = path.slice(1).filter((e) => e.fresh.length)
  return { path, sharedEvent, profiles, feeds, agreement, opposition, common, shifts }
}
