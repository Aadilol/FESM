import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const base = 'http://127.0.0.1:' + (process.env.PORT || 8080)
for (const path of ['/healthz', '/', '/about', '/preview.png', '/api/pulse', '/api/history?hours=24']) {
  const response = await fetch(base + path, { redirect: 'error', signal: AbortSignal.timeout(15000) })
  assert.equal(response.status, 200, path)
  if (path === '/preview.png') {
    const image = Buffer.from(await response.arrayBuffer())
    assert.ok(image.equals(readFileSync(process.argv[2] || 'dist/preview.png')), path)
  } else if (path === '/healthz') {
    assert.equal((await response.json()).status, 'ok')
  } else if (path.startsWith('/api/')) {
    const data = await response.json()
    if (path === '/api/pulse') assert.ok(data && 'feeds' in data && 'news' in data, path)
    else assert.ok(Array.isArray(data.frames), path)
  } else {
    assert.match(await response.text(), /FESM/)
  }
  console.log('OK', path)
}
