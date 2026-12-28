import { observe } from './observe.ts'
import { once } from 'node:events'
import { resolve } from 'node:path'
import { settings, loadSite, webServer } from './http.ts'
import { runtime } from './runtime.ts'
import { openReader } from './store.ts'

const address = settings(process.env)
const localStage = runtime.environment === 'staging' && process.env.FESM_LOCAL_STAGE === '1'
const files = loadSite(resolve(import.meta.dirname, localStage ? '../dist-staging' : '../dist'))
const store = openReader()
const server = webServer(store, files)
observe(server)
try {
  server.listen(address)
  await once(server, 'listening')
  if (localStage && process.env.FESM_LOCAL_COLLECT === '1') await import('./worker.ts')
} catch (error) {
  if (server.listening) server.close()
  await store.close()
  throw error
}
console.log('FESM listening', runtime.environment, address.host, address.port)

let stopping = false
async function stop() {
  if (stopping) return
  stopping = true
  console.log('FESM draining requests')
  setTimeout(() => process.exit(1), 180000).unref()
  await new Promise<void>(resolve => server.close(() => resolve()))
  await store.close()
  console.log('FESM stopped')
}
process.on('SIGTERM', stop)
process.on('SIGINT', stop)
