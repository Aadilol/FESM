import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { sourceState, summarizeHealth } from '../src/health.ts'
import { sourceHealth } from '../server/source-health.ts'
import { regional, feeds } from '../server/regional.ts'
import { acquire } from '../server/collector.ts'

const now = 1800000000000
const primary = { name: 'DEV', count: 1, lastSuccess: now, error: null, nextCheck: now + 60000 }
test('health distinguishes stopped, stalled, pending and failed feeds from fresh data', () => {
  const data = { asOf: now, feeds: [primary], health: { cycle: now, running: true, regional: [] } }
  assert.equal(summarizeHealth(data).label, 'Live')
  assert.equal(summarizeHealth(data, now + 150000).label, 'Delayed')
  assert.equal(sourceState(primary, now + 300000), 'Overdue')
  data.health.running = false
  assert.equal(summarizeHealth(data).label, 'Delayed')
  data.health.running = true
  data.health.regional.push({ ...primary, group:'Regional', error:'Timed out' })
  assert.equal(summarizeHealth(data).label, 'Live · partial')
  data.feeds = []
  assert.equal(summarizeHealth(data).label, 'Cached')
  data.health.regional = []
  assert.equal(summarizeHealth(data).label, 'Syncing')
})

test('regional errors preserve the last good fetch and clear after recovery', async t => {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  const news = regional(db)
  const lease = acquire(db, now)
  lease.finish(now)
  const source = 'BBC Africa'
  for (const name of Object.keys(feeds))
    db.prepare('INSERT INTO regional_status VALUES(?,?,?)').run(name, name === source ? 0 : now + 3600000, now - 100)
  let failed = true
  t.mock.method(globalThis, 'fetch', async () => failed ? new Response('', {status:503}) :
    new Response('<rss><channel><item><title>New satellite launched</title><link>https://example.org/news</link><pubDate>' + new Date(now).toUTCString() + '</pubDate></item></channel></rss>'))
  await news.refresh(now)
  const report = sourceHealth(db, now, true)
  assert.equal(report.running, true)
  assert.equal(report.regional.length, Object.keys(feeds).length)
  const row = report.regional.find(x => x.name === source)
  assert.equal(row.error, 'HTTP 503')
  assert.equal(row.lastSuccess, now - 100)
  failed = false
  await news.refresh(now + 600001)
  const updated = sourceHealth(db, now + 600001, true)
  assert.equal(updated.running, false)
  assert.equal(updated.regional.find(x => x.name === source).error, null)
})

test('API report aggregates latency and errors without logging request details', async t => {
  const { EventEmitter } = await import('node:events')
  const { observe } = await import('../server/observe.ts')
  let report, flush
  t.mock.method(globalThis, 'setInterval', fn => { flush = fn; return { unref() {} } })
  t.mock.method(console, 'log', text => { report = JSON.parse(text) })
  const server = new EventEmitter()
  observe(server)
  for (const code of [200, 429, 503]) {
    const response = Object.assign(new EventEmitter(), { writableFinished:true, statusCode:code })
    server.emit('request', { url:'/api/pulse?private=example' }, response)
    response.emit('close')
  }
  flush()
  assert.equal(report.requests, 3)
  assert.equal(report.errors, 1)
  assert.equal(report.limited, 1)
  assert.ok(report.meanMs >= 0)
  assert.ok(!JSON.stringify(report).includes('private'))
  flush()
  assert.equal(report.requests, 0)
})

test('a collector outage does not turn overdue feeds into publisher failures', () => {
  const data = { asOf: now, feeds: [primary], health: { running: false, cycle: now,
    regional: [{...primary, name:'Example', error:'HTTP 503', group:'Regional'}] } }
  const outage = summarizeHealth(data, now + 3600000)
  assert.equal(outage.collector, 'Stopped')
  assert.deepEqual(outage.overdue.map(f => f.name), ['DEV'])
  assert.deepEqual(outage.failed.map(f => f.name), ['Example'])
  data.health.running = true
  assert.equal(summarizeHealth(data, now + 3600000).collector, 'Stalled')
  data.health.cycle = 0
  assert.equal(summarizeHealth(data).collector, 'Starting')
  data.health.cycle = now
  assert.equal(summarizeHealth(data).collector, 'Running')
  assert.equal(summarizeHealth(data).label, 'Live · partial')
  delete data.health.cycle
  assert.equal(summarizeHealth(data).collector, 'On demand')
})

test('feed errors name blocked redirects without exposing private request details', async () => {
  const { feedFailure } = await import('../server/source.ts')
  assert.equal(feedFailure(Error('Unapproved source destination')), 'Redirect blocked')
  assert.equal(feedFailure(Error('HTTP 502')), 'HTTP 502')
  assert.equal(feedFailure(Error('https://example.com/?token=private')), 'Feed unavailable')
})
