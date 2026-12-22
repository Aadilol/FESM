import cityPoints from './city-points.json' with { type: 'json' }
const coordinates = new Map(
  (cityPoints as [string, number, number][]).map(([key, lon, lat]) => [
    key,
    [lon, lat] as [number, number],
  ]),
)
import { localEdition, publisherCountry } from './editions.ts'
import cities from './cities.json' with { type: 'json' }
import { countries } from '../src/geography.ts'
import type { Report } from './regional.ts'
import type { NewsReport } from '../src/news.ts'
const nations = new Map<string, string>()
const names = new Intl.DisplayNames('en', { type: 'region' })
for (const c of countries)
  if (/^[A-Z]{2}$/.test(c.code)) {
    nations.set(c.name.toLowerCase(), c.code)
    nations.set(names.of(c.code)!.toLowerCase(), c.code)
  }
for (const [label, code] of Object.entries({
  'united states': 'US',
  'united kingdom': 'GB',
  'south korea': 'KR',
  'north korea': 'KP',
  britain: 'GB',
  england: 'GB',
  wales: 'GB',
  scotland: 'GB',
  'northern ireland': 'GB',
  'sri lanka': 'LK',
  'hong kong': 'HK',
  macau: 'MO',
  macao: 'MO',
  'the netherlands': 'NL',
  'czech republic': 'CZ',
  türkiye: 'TR',
  gaza: 'PS',
  'west bank': 'PS',
  'dr congo': 'CD',
  'new zealand': 'NZ',
  'united arab emirates': 'AE',
  'ivory coast': 'CI',

  'cape verde': 'CV',
  'the bahamas': 'BS',
  'east timor': 'TL',
  bosnia: 'BA',
  uae: 'AE',
}))
  nations.set(label, code)
const abbreviations = new Map(
  Object.entries({ US: 'US', USA: 'US', UK: 'GB', UAE: 'AE', NZ: 'NZ', DRC: 'CD' }),
)
const local = new Map(
  Object.entries({
    london: 'GB',
    paris: 'FR',
    'new york': 'US',
    'new york city': 'US',
    'los angeles': 'US',
    'san francisco': 'US',
    toronto: 'CA',
    delhi: 'IN',
    'new delhi': 'IN',
    mumbai: 'IN',
    sydney: 'AU',
    melbourne: 'AU',
    tokyo: 'JP',
    osaka: 'JP',
    beirut: 'LB',
    kyiv: 'UA',
    moscow: 'RU',
    berlin: 'DE',
    madrid: 'ES',
    lagos: 'NG',
    abuja: 'NG',
    nairobi: 'KE',
    manila: 'PH',
    'rio de janeiro': 'BR',
    beijing: 'CN',
    'kuala lumpur': 'MY',
    dubai: 'AE',
    taipei: 'TW',
    istanbul: 'TR',
    dhaka: 'BD',
    seoul: 'KR',
    tehran: 'IR',
    'buenos aires': 'AR',
    'cape town': 'ZA',
    california: 'US',
    florida: 'US',
    texas: 'US',
    ontario: 'CA',
    quebec: 'CA',
    'british columbia': 'CA',
    alberta: 'CA',
    hokkaido: 'JP',
    kerala: 'IN',
    'tamil nadu': 'IN',
    maharashtra: 'IN',
    'uttar pradesh': 'IN',
    osun: 'NG',
    queensland: 'AU',
    'new south wales': 'AU',
    'south australia': 'AU',
    sindh: 'PK',
    auckland: 'NZ',
    bishkek: 'KG',
    tashkent: 'UZ',
    vilnius: 'LT',
    riga: 'LV',
    tallinn: 'EE',
    tbilisi: 'GE',
    accra: 'GH',
    kampala: 'UG',
    manama: 'BH',
    valletta: 'MT',
    doha: 'QA',
    suva: 'FJ',
    reykjavik: 'IS',
    reykjavík: 'IS',
    bucharest: 'RO',
    nicosia: 'CY',
    bridgetown: 'BB',
    'port moresby': 'PG',
    zagreb: 'HR',
    prague: 'CZ',
    warsaw: 'PL',
    bratislava: 'SK',
    budapest: 'HU',
    'mexico city': 'MX',
  }),
)
const blocked = new Set(
  'ashton eagle may march reading nice mobile orange victoria george union national central north south west east new united city white black green young team world state states big real best first country river major last general john king hope saint long park premier price high york china sea peace spring port court home labour house bank party reform police war death trump star attack summer winter deal place final capital win centre season leaders ball game dollar power health market right day president news live'.split(
    ' ',
  ),
)
const cityNames: Record<string, string> = cities
export function cityCountry(name: string) {
  const key = name.toLowerCase()
  if (blocked.has(key) || !Object.hasOwn(cityNames, key)) return ''
  return cityNames[key].toUpperCase()
}
function mentions(raw: string) {
  const text = raw
    .replace(/\bS\. Korea/g, 'South Korea')
    .replace(/\bN\. Korea/g, 'North Korea')
    .replace(/\bU\.([SK])\./g, 'U$1')
  const words = [...text.matchAll(/[\p{L}\p{M}]+(?:-[\p{L}\p{M}]+)*/gu)]
  const hits = []
  for (let i = 0; i < words.length; i++) {
    const word = words[i],
      at = word.index!
    if (!/^\p{Lu}/u.test(word[0])) continue
    const prefix = text.slice(0, at)
    const located =
      /\b(?:in|at|across|near|outside|throughout|hits?|strikes?|rocks?|devastates?|makes? landfall in|off the coast of|offshore near|on the outskirts of|just outside|close to) (?:the )?(?:(?:southern|northern|eastern|western|central|north|south|east|west|northeast|northwest|southeast|southwest) )?$/i.test(
        prefix,
      )
    for (let size = Math.min(5, words.length - i); size; size--) {
      const end = words[i + size - 1],
        tail = end.index! + end[0].length
      const label = text.slice(at, tail),
        key = label.toLowerCase()
      const nation = nations.get(key) ?? abbreviations.get(label)
      const city = cityCountry(key)
      const code = nation ?? local.get(key) ?? (located && city.length && key.length >= 5 ? city : '')
      if (
        !code ||
        /^\s*\$/.test(text.slice(tail)) ||
        key === 'georgia' ||
        (key === 'jordan' && !located) ||
        (key === 'chad' && !located) ||
        (key === 'turkey' && /turkey (dinner|meat|prices|farm|season)/i.test(text))
      )
        continue
      if (
        /^(?: sea| ocean| airlines| cup| open| times| united| city fc| stock exchange| dollar| embassy| border| strait)\b/i.test(
          text.slice(tail),
        )
      )
        continue
      if (!nation && !located && !local.has(key)) continue
      if (
        !nation &&
        /^ [A-Z]/.test(text.slice(tail)) &&
        !local.has(key) &&
        !/^ (?:India|China|Japan|Australia|Canada|France)\b/.test(text.slice(tail))
      )
        continue
      const venue =
        /\b(?:took place|occurred|was held|made landfall|was discovered|was detected|broke out|erupted) (?:in|near|at) (?:the )?$/i.test(
          prefix,
        )
      const affected =
        /\b(?:spread(?:s|ing)? to|has spread into|spilled into|also (?:hit|hits|affected|affects|reached)|left thousands homeless in|caused flooding in|triggered evacuations in|disrupted flights in|forced evacuations in) (?:the )?$/i.test(
          prefix,
        ) &&
        !/\b(?:may|might|could|expected to|not|never|risk of|unlikely to)\b[^.!?]{0,50}$/i.test(prefix)
      hits.push({
        code,
        label,
        located,
        venue,
        affected,
        at,
        city: !nation,
        geo: !nation && city === code,
      })
      i += size - 1
      break
    }
  }
  return hits
}
const categories: [string, RegExp][] = [
  [
    'World',
    /\b(bomb threats?|human trafficking|traffickers?|migrants? rescued|rescue[sd]? \d+ migrants?)\b/i,
  ],
  ['Economy', /\b(employment|jobless|unemployment|payrolls?)\b/i],
  [
    'Health',
    /\b(outbreaks?|disease|virus|covid|influenza|flu|mers|nipah|epidemic|infection|infected|vaccine|cancer|malaria|cholera|hospital|measles|dengue|health|pandemic|mpox|treatment|patients?)\b/i,
  ],
  [
    'Climate',
    /\b(flood\w*|hurricane|typhoon|landslide\w*|cyclone|earthquake|quake|tornado|storm\w*|wildfires?|drought|emissions|climate|pollution|heatwave|tsunami|spill|volcano|blizzard|snowstorm)\b/i,
  ],
  [
    'Sport',
    /\b(sports?|football|cricket|rugby|tennis|olympic\w*|medals?|champions?\w*|tournament|world cup|league|soccer|handball|basketball|fifa|athletics|boxing|grand slam|nba|nfl|goalkeeper|wicket\w*)\b/i,
  ],
  [
    'Science',
    /\b(scien\w+|research\w*|discover\w*|invention\w*|invent\w*|breakthrough|archaeolog\w*|fossil\w*|spacecraft|satellite\w*|rocket|engineers?|prototype|technology|innovation|fusion|telescope|first.ever|world.s first|patent|robot\w*|battery|quantum|new species|space station)\b/i,
  ],
  [
    'World',
    /\b(war|conflict|peace|ceasefire|drone\w*|missile\w*|bomb\w*|military|troops|army|airstrikes?|strike\w*|sanctions|attack\w*|hostages?|kill\w*|dead|deaths?|blast|shooting|protests?|crash\w*|disaster|emergency|rescue\w*|evacuat\w*|refugee\w*|explosion|collapse)\b/i,
  ],
  [
    'Politics',
    /\b(election\w*|government|congress|senate|minister\w*|pm|president\w*|politic\w*|parliament\w*|vote\w*|voting|referendum|governor|court|justice|ruling|polic\w*|law\w*|leader\w*|bill|bans?|banned|summit|diploma\w*|cabinet|campaign|opposition|coup|resign\w*|trump|modi|putin|zelensky\w*)\b/i,
  ],
  [
    'Economy',
    /\b(econom\w*|tariffs?|trade|gdp|inflation|interest rates?|exports?|central bank|budget|energy|oil|jobs|workers|unemployment|billion|recession|railway|industry)\b/i,
  ],
]
export function locate(r: Report): NewsReport | undefined {
  const { title, summary, source, url, published, seen } = r
  if (
    /\b(fashion calendar|congratulatory|congratulates?|birthday wishes|advertorial|press release|sponsored content|partner content|horoscopes?|front pages?|gift guide|winning numbers|live updates|live scores?|how to watch|opinion|editorial|podcast|quiz|horoscope|betting|predictions|roundup|news in brief|photos of|in pictures|sponsored|newsletter)\b|^live[: ]/i.test(
      title,
    )
  )
    return
  if (
    /^zapping haiti|^today.s front pages|^travel guide|^weekly review|^letters to the editor/i.test(
      title,
    )
  )
    return
  const category =
    source === 'WHO'
      ? 'Health'
      : /Sport|ESPN/.test(source)
        ? 'Sport'
        : /Phys.org|BBC Science|ScienceDaily/.test(source)
          ? 'Science'
          : /Health|Medical Xpress/.test(source)
            ? 'Health'
            : (categories.find(([, re]) => re.test(title))?.[0] ??
              categories.find(([, re]) => re.test(summary))?.[0])
  if (!category) return
  const headline = mentions(title),
    details = mentions(summary)
  // A consequence elsewhere is evidence of reach, not a second event anchor.
  const head = headline.filter((h) => !h.affected),
    body = details.filter((h) => !h.affected)
  const explicit = head.filter((h) => h.located)
  const bodyPlace = body.filter((h) => h.located)
  const venue = bodyPlace.filter((h) => h.venue)
  const candidates =
    !explicit.length &&
    venue.length &&
    (category === 'Sport' || !head.length || head.some((h) => venue.some((v) => h.code === v.code)))
      ? venue
      : explicit.length
        ? explicit
        : category === 'Sport'
          ? bodyPlace
          : head.length
            ? head
            : bodyPlace
  if (!candidates.length || new Set(candidates.map((h) => h.code)).size > 1) return
  const hit = candidates.find((h) => h.city) ?? candidates[0]
  if (category !== 'Sport' && new Set(head.map((h) => h.code)).size > 2) return
  if (
    head.includes(hit) &&
    head.some((h) => h.code !== hit.code) &&
    /\b(?:and|or)\s+/i.test(title.slice(hit.at + hit.label.length)) &&
    head.some((h) => h.at > hit.at && h.code !== hit.code)
  )
    return
  if (
    !hit.located &&
    /\b(?:strike on|accuses|summons|slams|blames|criticises|urges|sanctions against|attacked in|warns against|calls on)\b/i.test(
      title,
    )
  )
    return
  if (!hit.located && category === 'Sport') return
  if (!hit.located && bodyPlace.length && !bodyPlace.some((h) => h.code === hit.code)) return
  if (
    !hit.located &&
    /\b(says?|warns?|urges?|condemns?|accuses?|blames?|denies|reacts|slams)\b/i.test(title) &&
    !body.some((h) => h.code === hit.code)
  )
    return
  if (
    category === 'Sport' &&
    /European football:|schedule|results|fixtures|preview|predictions/i.test(title)
  )
    return
  if (
    !hit.located &&
    hit.city &&
    !body.some((h) => h.code === hit.code) &&
    !title.includes(hit.label + "'s")
  )
    return
  const inTitle = head.includes(hit)
  const repeated = body.some((h) => h.code === hit.code)
  const direct = hit.located && (inTitle || venue.includes(hit))
  const affected = new Map<string, string>()
  for (const [hits, text] of [
    [headline, title],
    [details, summary],
  ] as const)
    for (const h of hits)
      if (h.affected && h.code !== hit.code && !affected.has(h.code))
        affected.set(h.code, text.split(/(?<=[.!?])\s+/).find((line) => line.includes(h.label)) ?? text)
  return {
    confidence: direct ? 'High' : hit.located || repeated ? 'Medium' : 'Limited',
    reason: hit.located
      ? inTitle
        ? 'Location cue in headline'
        : venue.includes(hit)
          ? 'Explicit event venue in summary'
          : 'Location cue in summary'
      : repeated
        ? 'Place named in both headline and summary'
        : 'Place named without a direct location cue',
    affected: [...affected].map(([code, evidence]) => ({ code, evidence })),
    cityPoint: hit.geo && hit.city && hit.located ? coordinates.get(hit.label.toLowerCase()) : undefined,
    image: r.image ?? undefined,
    code: hit.code,
    publisherCountry: publisherCountry(source),
    local: localEdition(source, hit.code),
    source,
    title,
    published,
    seen,
    url,
    category,
    place: hit.label,
    basis: (hit.geo ? 'GeoNames · ' : '') + (head.includes(hit) ? 'Headline' : 'Report summary'),
    context: head.includes(hit) ? '' : summary,
  }
}
