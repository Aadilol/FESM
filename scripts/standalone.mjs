import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { build } from 'vite'

const demo = process.argv.includes('--public-demo')
if (demo) process.env.FESM_ENV = 'staging'
const { requireLocalRuntime, runtime } = await import('../server/runtime.ts')
const { openReader, openStore } = await import('../server/store.ts')
const { snapshotEventHistory } = await import('../server/event-ledger.ts')

requireLocalRuntime()
function recordedAt() {
  const db = new DatabaseSync(runtime.database, { readOnly: true })
  try {
    const time = Number(db.prepare('SELECT MAX(at) AS at FROM timeline WHERE recorded=1').get()?.at)
    if (!Number.isSafeInteger(time) || time <= 0 || time > Date.now())
      throw Error('No recorded snapshot found. Start FESM and let the collector complete a cycle.')
    return time
  } finally {
    db.close()
  }
}

const at = demo ? recordedAt() : undefined
const store = demo ? openReader() : openStore()
const { snapshot, archive } = await (async () => {
  try {
    const snapshot = store.snapshot(at)
    if (demo) snapshot.health = undefined
    const archive = store.archive(demo ? 168 : 720, snapshot.asOf, !demo)
    return { snapshot, archive }
  } finally {
    await store.close()
  }
})()
if (!snapshot.clusters.some((c) => c.count))
  throw Error('Run npm run collect to populate the local cache before exporting.')
const embedded = value => JSON.stringify(value).replaceAll('<', '\\u003c')
const buildDir = demo ? '.murmur-demo-build' : 'dist'
await build({ build: { outDir: buildDir } })
const file = (path) => readFileSync(buildDir + path, 'utf8')
const asData = (path, mime) =>
  'data:' + mime + ';base64,' + readFileSync(buildDir + path).toString('base64')
const logo = asData('/fesm.svg', 'image/svg+xml')
let scriptHash
const html = file('/index.html')
  .replace(/<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/, (_, path) => {
    const css = file(path).replace(
      /url\((\/assets\/[^)]+\.woff2)\)/g,
      (_, font) => 'url(' + asData(font, 'font/woff2') + ')',
    )
    return '<style>' + css + '</style>'
  })
  .replace(/<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>/, (_, path) => {
    const script = file(path).replace(/<\/script/gi, '<\\/script')
    scriptHash = createHash('sha256').update(script.replace(/\r\n?/g, '\n')).digest('base64')
    return '<script type="module">' + script + '</script>'
  })
  .replaceAll('/fesm.svg', logo)
if (html.includes('/assets/') || !html.includes('<script type="module">') || !html.includes('<style>')) {
  throw Error('Unexpected Vite output. Check asset paths before exporting.')
}
const output = html.replace('</body>', () =>
  '<script id="snapshot" type="application/json">' + embedded(snapshot) +
  '</script><script id="archive" type="application/json">' + embedded(archive) +
  '</script></body>')
if (demo) {
  const directory = '.murmur-public-demo'
  const date = new Date(snapshot.asOf).toISOString()
  const db = new DatabaseSync(runtime.database, { readOnly: true })
  let storyHistory
  try {
    storyHistory = snapshotEventHistory(db, snapshot.news ?? [], snapshot.asOf)
  } finally {
    db.close()
  }
  mkdirSync(directory, { recursive: true })
  writeFileSync(directory + '/.vercelignore', '*\n!index.html\n!vercel.json\n')
  writeFileSync(directory + '/index.html', output
    .replace('</head>', '<meta name="fesm-public-snapshot" content="' + date + '">\n</head>')
    .replace(/<title>.*?<\/title>/, '<title>fesm.tt-demo</title>')
    .replace('</body>', () =>
      '<script id="story-history" type="application/json">' + embedded(storyHistory) + '</script></body>'))
  writeFileSync(directory + '/vercel.json', JSON.stringify({
    framework: null, buildCommand: null, installCommand: null, outputDirectory: '.',
    headers: [{ source: '/(.*)', headers: [
      { key: 'Content-Security-Policy', value: [
        "default-src 'none'", "base-uri 'none'", "frame-ancestors 'none'", "form-action 'none'",
        "script-src 'sha256-" + scriptHash + "'", "style-src 'unsafe-inline'",
        "connect-src 'none'", "font-src data:", "img-src https: data:",
      ].join('; ') },
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'X-Content-Type-Options', value: 'nosniff' },
    ] }],
  }, null, 2) + '\n')
  console.log('Public snapshot for ' + date + ' with ' + Object.keys(storyHistory).length +
    ' story timelines saved in ' + directory + '/index.html')
} else {
  writeFileSync('dist/FESM.html', output)
  console.log('Standalone preview saved in dist/FESM.html')
}
