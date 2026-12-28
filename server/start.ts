import { supervise } from './supervise.ts'
import { observe } from './observe.ts'
import { spawn } from 'node:child_process'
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
} catch (error) {
  await store.close()
  throw error
}
console.log('FESM listening', runtime.environment, address.host, address.port)

const stopCollector = localStage ? supervise() : undefined
if (localStage && process.platform === 'win32' && process.env.FESM_LOCAL_OPEN_BROWSER === '1') {
  const browser = spawn('powershell.exe', ['-NoProfile', '-Command', "Start-Process 'http://127.0.0.1:8081/'"], {
    stdio: 'ignore',
    windowsHide: true,
  })
  browser.on('error', () => console.warn('Open http://127.0.0.1:8081/ in your browser.'))
  browser.on('exit', code => {
    if (code !== 0) console.warn('Open http://127.0.0.1:8081/ in your browser.')
  })
}
let stopping = false
async function stop() {
  if (stopping) return
  stopping = true
  console.log('FESM draining requests')
  setTimeout(() => process.exit(1), 180000).unref()
  await Promise.all([stopCollector?.(), new Promise<void>(resolve => server.close(() => resolve()))])
  await store.close()
  console.log('FESM stopped')
}
process.on('SIGTERM', stop)
process.on('SIGINT', stop)
