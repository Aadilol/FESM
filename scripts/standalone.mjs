import { readFileSync, writeFileSync } from 'node:fs'
import { build } from 'vite'

import { requireLocalRuntime } from '../server/runtime.ts'
import { openStore } from '../server/store.ts'

requireLocalRuntime()
const store = openStore()
const snapshot = store.snapshot()
const archive = JSON.stringify(store.archive(720, snapshot.asOf, true)).replaceAll('<', '\\u003c')
await store.close()
if (!snapshot.clusters.some((c) => c.count))
  throw Error('Run npm run collect to populate the local cache before exporting.')
const payload = JSON.stringify(snapshot).replaceAll('<', '\\u003c')
await build()
const file = (path) => readFileSync('dist' + path, 'utf8')
const asData = (path, mime) =>
  'data:' + mime + ';base64,' + readFileSync('dist' + path).toString('base64')
const logo = asData('/fesm.svg', 'image/svg+xml')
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
    return '<script type="module">' + script + '</script>'
  })
  .replaceAll('/fesm.svg', logo)
if (html.includes('/assets/') || !html.includes('<script type="module">') || !html.includes('<style>')) {
  throw Error('Unexpected Vite output. Check asset paths before exporting.')
}
writeFileSync(
  'dist/FESM.html',
  html.replace(
    '</body>',
    () =>
      '<script id="snapshot" type="application/json">' +
      payload +
      '</script><script id="archive" type="application/json">' +
      archive +
      '</script></body>',
  ),
)
console.log('Standalone preview saved in dist/FESM.html')
