import { test } from 'node:test'
import assert from 'node:assert/strict'
import { apiBudget } from '../server/security.ts'
import { publicLink, boundedText, sourceFetch } from '../server/source.ts'
import { feeds } from '../server/regional.ts'
import { endpoint } from '../server/feeds.ts'
import { platforms } from '../src/topics.ts'

test('per-client budgets refill and only use proxy identities in Caddy mode', () => {
  let now = 10000
  const request = ip => ({ socket: { remoteAddress: '127.0.0.1' }, headers: { 'x-fesm-client': ip } })
  for (const trusted of [false, true]) {
    const allowed = apiBudget(trusted, () => now)
    const a = request('192.0.2.1')
    for (let i = 0; i < 120; i++) assert.equal(allowed(a), true)
    assert.equal(allowed(a), false)
    assert.equal(allowed(request('192.0.2.2')), trusted)
    now += 1000
    assert.equal(allowed(a), true)
    assert.equal(allowed(a), false)
  }
})

test('configured feeds meet the HTTPS policy and local or credentialed links are rejected', () => {
  for (const item of [...Object.values(feeds), ...platforms.map(name => endpoint(name, Date.now()))]) {
    const url = new URL(item)
    assert.equal(url.protocol, 'https:')
    assert.ok(publicLink(url), item)
  }
  for (const item of ['https://localhost/', 'https://127.0.0.1/', 'https://[::1]/',
    'https://name@example.org/', 'https://host.local/', 'https://example.org:8000/'])
    assert.equal(publicLink(new URL(item)), false)
})

test('collector follows a publisher path change and stops before a different publisher', async t => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    calls.push(url)
    assert.equal(init.redirect, 'manual')
    const location = calls.length === 1 ? '/new' : 'https://other.example.org/news'
    return new Response(null, { status: 302, headers: { location } })
  })
  await assert.rejects(sourceFetch('https://news.example.org/start', {}), /Unapproved/)
  assert.deepEqual(calls, ['https://news.example.org/start', 'https://news.example.org/new'])
})

test('source response limits count UTF-8 bytes', async () => {
  assert.equal(await boundedText(new Response('é'), 2), 'é')
  await assert.rejects(boundedText(new Response('é'), 1), /too large/)
})
