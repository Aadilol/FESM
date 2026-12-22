import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { DatabaseSync } from 'node:sqlite'
import { settings, webServer, loadSite } from '../server/http.ts'
import { createStore } from '../server/store.ts'

test('server requires explicit environment and validates bind settings', () => {
  for (const FESM_ENV of [undefined, 'development', 'prod'])
    assert.throws(() => settings({ FESM_ENV }), /FESM_ENV/)
  assert.deepEqual(settings({ FESM_ENV: 'production' }), { host: '127.0.0.1', port: 8080 })
  for (const PORT of ['0', '65536', '80x', ''])
    assert.throws(() => settings({ FESM_ENV: 'staging', PORT }), /PORT/)
  assert.throws(() => settings({ FESM_ENV: 'staging', HOST: 'bad' }), /HOST/)
})

test('compiled site, private files, health and live API use one listener', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'fesm-web-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  mkdirSync(join(dir, 'assets'))
  const write = (name, text) => writeFileSync(join(dir, name), text)
  write('index.html', '<script src="/assets/index-12345678.js"></script>')
  write('fesm.svg', '<svg/>')
  write('FESM.html', 'private archive')
  assert.throws(() => loadSite(dir), /Incomplete/)
  write('assets/index-12345678.js', 'export {}')
  const db = new DatabaseSync(':memory:')
  const store = createStore(db, undefined, false, false)
  let refreshes = 0
  store.refresh = async () => { refreshes++ }
  db.exec('PRAGMA query_only=ON')
  const server = webServer(store, loadSite(dir))
  t.after(async () => {
    await new Promise(resolve => server.close(resolve))
    await store.close()
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const get = (path, method = 'GET') =>
    fetch('http://127.0.0.1:' + server.address().port + path, { method })
  assert.equal((await get('/healthz')).status, 200)
  const page = await get('/?test=1')
  assert.match(await page.text(), /script/)
  assert.match(page.headers.get('content-security-policy'), /script-src 'self';/)
  assert.match(page.headers.get('content-security-policy'), /frame-ancestors 'none'/)
  assert.equal(page.headers.get('referrer-policy'), 'no-referrer')
  assert.equal((await get('/?' + 'q'.repeat(4096))).status, 414)
  assert.equal((await fetch(page.url, { method: 'POST', body: 'test' })).status, 413)
  const asset = await get('/assets/index-12345678.js', 'HEAD')
  assert.equal(asset.status, 200)
  assert.match(asset.headers.get('cache-control'), /immutable/)
  assert.equal(await asset.text(), '')
  for (const path of ['/FESM.html', '/.env.server', '/server/start.ts', '/api/unknown', '/.murmur/pulse.sqlite'])
    assert.equal((await get(path)).status, 404)
  assert.equal((await get('/api/pulse', 'POST')).status, 405)
  assert.equal((await get('/api/history?hours=8')).status, 400)
  const live = await get('/api/pulse')
  assert.equal(live.headers.get('cache-control'), 'private, no-cache')
  assert.equal(live.headers.get('content-encoding'), 'gzip')
  assert.equal(live.headers.get('vary'), 'Accept-Encoding')
  const again = await fetch(live.url, { headers: { 'If-None-Match': live.headers.get('etag') } })
  assert.equal(again.status, 304)
  assert.equal(await again.text(), '')
  const plain = await fetch(live.url, { headers: { 'Accept-Encoding': 'gzip;q=0' } })
  assert.equal(plain.headers.get('content-encoding'), null)
  assert.deepEqual(await plain.json(), await live.clone().json())
  assert.ok((await live.json()).clusters.length)
  const saved = await get('/api/history?hours=24')
  assert.ok((await saved.json()).first)
  const version = saved.headers.get('x-fesm-version')
  assert.ok(version)
  assert.equal((await get('/api/history?hours=24&base=' + version)).status, 204)
  assert.equal((await get('/api/history?hours=24&base=expired')).status, 200)
  assert.equal(refreshes, 0)
  store.healthy = () => false
  assert.equal((await get('/healthz')).status, 503)
})
