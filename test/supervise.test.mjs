import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { EventEmitter } from 'node:events'
import { acquire } from '../server/collector.ts'
import { supervise } from '../server/supervise.ts'

function setup(t, existing = false) {
  const db = new DatabaseSync(':memory:')
  t.mock.timers.enable({ apis: ['Date', 'setInterval', 'setTimeout'], now: 1800000000000 })
  const other = existing ? acquire(db) : null
  const workers = []
  const stop = supervise(db, () => {
    const lease = acquire(db)
    const worker = Object.assign(new EventEmitter(), {
      lease, connected: true, killed: false,
      kill() { this.killed = true; this.emit('close'); return true },
      disconnect() { this.connected = false; this.emit('close') },
    })
    workers.push(worker)
    return worker
  })
  function acknowledge() {
    const worker = workers.at(-1)
    worker.emit('message', worker.lease.owner)
    return worker
  }
  t.after(stop)
  return { db, workers, acknowledge, other, stop, tick: ms => t.mock.timers.tick(ms) }
}

test('automatic launch and backoff after crashes; intentional stop never respawns', async t => {
  const { workers, acknowledge, stop, tick } = setup(t)
  assert.equal(workers.length, 1)
  acknowledge().kill()
  tick(5000)
  assert.equal(workers.length, 2)
  acknowledge().kill()
  tick(5000)
  assert.equal(workers.length, 2)
  tick(5000)
  assert.equal(workers.length, 3)
  const last = acknowledge()
  await stop()
  assert.equal(last.connected, false)
  tick(180000)
  assert.equal(workers.length, 3)
})

test('a renewing process with no completed cycles is replaced after 150 seconds', t => {
  const { workers, acknowledge, tick } = setup(t)
  const first = acknowledge()
  tick(60000)
  first.lease.finish(Date.now())
  tick(120000)
  first.lease.renew(Date.now())
  tick(25000)
  assert.equal(first.killed, false)
  tick(5000)
  assert.equal(first.killed, true)
  tick(5000)
  assert.equal(workers.length, 2)
})

test('supervisor respects an external collector and cannot release a successor lease', t => {
  const { db, workers, other, acknowledge, tick } = setup(t, true)
  tick(60000)
  assert.equal(workers.length, 0)
  other.release()
  tick(5000)
  const first = acknowledge()
  first.lease.release()
  const successor = acquire(db)
  first.kill()
  tick(30000)
  assert.equal(workers.length, 1)
  successor.renew(Date.now())
})
