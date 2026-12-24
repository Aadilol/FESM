import { platforms } from '../src/topics.ts'
import { feeds } from './regional.ts'
import { countries } from '../src/geography.ts'
import { sharedView, shareId } from '../src/share.ts'
import type { openStore } from './store.ts'

const escape = (v: string) => v.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const about = 'Explore what people are talking about, where stories are unfolding and how coverage changes over time.'
const list = (items: readonly string[]) => '<ul>' + items.map(s => '<li>' + escape(s) + '</li>').join('') + '</ul>'
const pages = new Map([
  ['/about', ['About FESM', about, `
    <h2>Four eyes see more (than two)</h2>
    <p>A story can lead the news in one country and barely register elsewhere. FESM puts those differences on a map. Each morning, start with Global Headlines, rotate the globe and see which local stories come into view.</p>
    <h2>Two ways to explore</h2>
    <p>Geographic places events where reporting says they happened. Semantic puts related topics near one another. Open Topics to compare communities, or rewind the timeline to see what was visible earlier.</p>
    <p>Our sample depends on the feeds we can reach. A quiet area may reflect a gap in coverage.</p>`]],
  ['/methodology', ['How it works', 'Follow a public post from collection to the globe.', `
    <h2>Collection and grouping</h2>
    <p>We check feeds on individual schedules. Similar titles, shared names, publication times and locations help us group reports. A local MiniLM model also compares the meaning of headlines to find conversations across feeds. Grouping can miss connections or merge separate events.</p>
    <h2>Reading the map</h2>
    <p>In Geographic news, location means where a report places an event. Open the location evidence to check the basis.</p>
    <p>In Semantic, cluster size reflects activity. In Topics, larger tiles represent more posts and colour reflects growth. Blue tones reverse in dark mode. Open the question mark on each view for its legend.</p>
    <h2>Ranking and evidence</h2>
    <p>Recency, independent publisher coverage, impact cues and regional spread influence news ranking. We reduce repeats and balance publishers and categories. These scores measure attention. They cannot verify a claim or establish public opinion.</p>
    <p>Trace Origin starts with the earliest post we observed. Timing alone cannot establish influence. Narrative labels describe patterns in wording, which may miss irony, context or disagreement.</p>
    <h2>Sharing and replay</h2>
    <p>Links to saved briefing stories open their original edition while it remains in the seven-day archive. Live links follow changing coverage. Replay links use the nearest available earlier snapshot. Archives are sampled and can have gaps. Reports usually leave the geographic feed after seven days. Old links may expire.</p>`]],
  ['/sources', ['Sources & attribution', 'FESM links to original reporting. Each publisher is credited alongside its posts.', `
    <h2>Coverage</h2><p>Our selection favours English-language reporting, including local English editions. Feed availability and publication frequency vary. Open Source health in Settings for recent fetches and failures.</p>
    <h2>Primary feeds · ${platforms.length}</h2>${list(platforms)}
    <h2>Regional and specialist feeds · ${Object.keys(feeds).length}</h2>${list(Object.keys(feeds).sort())}
    <h2>Credits</h2><p>Headlines, excerpts and images come from their credited sources. Follow publisher links to read the full article. City data adapted from <a href="https://www.geonames.org/">GeoNames ↗</a> under <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0 ↗</a>.</p>`]],
  ['/privacy', ['Privacy', 'You can explore FESM without an account.', `
    <h2>On your device</h2><p>Your browser remembers your last visit, conversation identifiers and activity counts for comparison, introduction dismissal, up to ten recently opened event identifiers and reading cutoffs for seven days, your globe model, paper theme, spread particles and the sound and vibration setting. Clear site data to reset them. Your comparison stays in this browser. Search filters the loaded collection locally.</p>
    <h2>Requests and links</h2><p>Our server processes IP addresses to deliver pages and limit requests. The app logs aggregate performance and errors. The hosting provider may also record requests. External image hosts receive your IP address when images load. Following a publisher link takes you to its site.</p>
    <p>Shared links can reveal the story, country, filters and time you selected. Anyone with the link can open it. Sharing uses your device’s share menu or clipboard.</p>
    <h2>Public content</h2><p>We store public titles, excerpts, links, timestamps and attribution. We may send public account names to GitHub or DEV to estimate a country. The active feed cache typically covers seven days. Timeline snapshots may retain samples for 30 days. Database backups may retain older material.</p>`]],
  ['/terms', ['Terms of use', 'Use FESM to explore coverage and check the original sources before relying on a report.', `
    <h2>Coverage changes</h2><p>Feeds may be delayed, incomplete or unavailable. Location, grouping and ranking are estimates. For urgent updates, check the relevant official authority.</p>
    <h2>Responsible use</h2><p>Respect service limits and other people’s privacy. Do not use location estimates to identify or track individuals. Share links to FESM or the publisher. Check the publisher’s terms before reusing text or images.</p>
    <p>For attribution errors or removal requests, see <a href="/contact">Contact & corrections →</a>.</p>`]],
  ['/contact', ['Contact & corrections', 'Report a misplaced event, missing credit, privacy concern or broken source.', `
    <h2>What to include</h2><p>Copy the FESM link from the story, include the original publisher’s URL and describe what needs review. Please leave out sensitive personal information.</p>
    <textarea aria-label="Correction template" readonly rows="5">FESM link:
Publisher link:
Issue:
Suggested correction:
Supporting source:</textarea>`]],
])

export function publicPages(store: ReturnType<typeof openStore>, origin: string, email = '') {
  const base = origin ? new URL(origin).origin : ''
  if (base && !/^https?:\/\//.test(base)) throw Error('Invalid public origin')
  const contact = /^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i.test(email) ? email : ''
  let expires = 0
  const titles = new Map<string, string[]>()
  function metadata(url: URL, title: string, description: string) {
    const canonical = escape(base + url.pathname + url.search)
    const image = base + '/preview.png'
    return `<title>${escape(title)}</title><meta name="description" content="${escape(description)}">
    <meta property="og:site_name" content="FESM"><meta property="og:type" content="website">
    <meta property="og:url" content="${canonical}"><link rel="canonical" href="${canonical}">
    <meta property="og:title" content="${escape(title)}"><meta property="og:description" content="${escape(description)}">
    <meta property="og:image" content="${image}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
    <meta property="og:image:alt" content="FESM pixel globe"><meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${escape(title)}"><meta name="twitter:description" content="${escape(description)}"><meta name="twitter:image" content="${image}">`
  }
  return (path: string, html = '') => {
    if (!path.startsWith('/') || path.startsWith('//') || path.includes('\\')) return
    const url = new URL(path, 'http://localhost')
    const info = pages.get(url.pathname)
    if (info) {
      const [title, intro, content] = info
      const nav = [...pages].map(([route,[label]]) => `<a href="${route}" ${url.pathname === route ? 'aria-current="page"' : ''}>${label}</a>`).join('')
      return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
      ${metadata(url,title === 'About FESM' ? title : title + ' · FESM',intro)}<link rel="stylesheet" href="/field.css"></head>
      <body><header><a href="/">FESM</a><a href="/">Open globe →</a></header><main><nav>${nav}</nav>
      <article><h1>${title}</h1><p>${intro}</p>${content}
      ${url.pathname !== '/contact' ? '' : contact ? `<p><a href="mailto:${contact}">${contact} ↗</a></p>` : '<p>Direct contact is currently unavailable. For corrections to an article, contact its publisher.</p>'}
      <footer><a href="/">Return to globe →</a></footer></article></main></body></html>`
    }
    if (!html || !['/', '/index.html'].includes(url.pathname)) return
    const view = sharedView(url.searchParams)
    let title = 'FESM — Four Eyes See More (Than Two)', description = about
    if (view) {
      const country = countries.find(c => c.code === view.country)
      if (country && view.country) {
        title = country.name + ' · FESM country briefing'
        description = 'Explore local and international coverage of events in ' + country.name + '.'
      }
      if (view.story || view.brief || view.trace) {
        if (Date.now() >= expires) {
          const data = store.snapshot()
          titles.clear()
          for (const r of data.news ?? []) titles.set(r.code + shareId(r.url), [r.title, r.source])
          for (const g of data.discovery.groups) titles.set(shareId(g.key), [g.name, g.stories.length + ' posts'])
          expires = Date.now() + 30000
        }
        const item = titles.get(view.country + (view.story || view.brief || view.trace))
        if (item) {
          title = item[0] + ' · FESM'
          description = item[1] + ' · ' + (view.story ? country?.name || 'Regional news' : view.trace ? 'Trace origin' : 'Daily briefing')
        }
      }
    }
    return html.replace(/<title>.*?<\/title>/, () => metadata(url,title,description))
  }
}
