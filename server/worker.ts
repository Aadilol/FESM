import { acquire, cadence, collector } from './collector.ts'
import { openDatabase, runtime } from './runtime.ts'
import { createStore } from './store.ts'

if (runtime.environment === 'development')
  throw Error('Set FESM_ENV to staging or production for continuous collection')

const db = openDatabase()
const lease = acquire(db)
process.send?.(lease.owner)
const store = createStore(db, undefined, true)
const worker = collector(store, lease)
let stopping = false

async function stop() {
  if (stopping) return
  stopping = true
  clearInterval(timer)
  setTimeout(() => process.exit(1), 180000).unref()
  await worker.stop()
  await store.close()
  if (process.connected) process.disconnect()
  console.log('Collector stopped')
}

async function run() {
  try {
    await worker.tick()
  } catch (error) {
    console.error('Collector failed', error)
    process.exitCode = 1
    await stop()
  }
}
const timer = setInterval(run, cadence)
process.on('disconnect', stop)
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
console.log('Starting collector', runtime.environment)
void run()
