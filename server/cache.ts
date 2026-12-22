import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import { Worker } from 'node:worker_threads'
import { promisify } from 'node:util'
import { gzip } from 'node:zlib'
import type { RangeHours } from '../src/history.ts'
import type { openStore } from './store.ts'

type Store = ReturnType<typeof openStore>
type Plan = ReturnType<Store['selectHistory']>
type ResponseData = { tag: string; bytes: Promise<Buffer> }
type Version = Plan & { id: string }
type Window = {
  checked: number
  versions: Version[]
  responses: Map<string, ResponseData>
}
const compress = promisify(gzip)

// Serialize cold builds across ranges to bound peak memory during simultaneous visits.
function encode(rows: Uint8Array[], first: number, order?: number[]) {
  return new Promise<Buffer>((done, fail) => {
    const worker = new Worker(resolve('server/pack-worker.ts'), {
      workerData: { rows, first, order },
      execArgv: [],
    })
    worker.once('message', (data: Uint8Array) => done(Buffer.from(data.buffer, data.byteOffset, data.byteLength)))
    worker.once('error', fail)
    worker.once('exit', () => fail(Error('Archive worker exited without a result')))
  })
}

export function responseCache(store: Store, clock = Date.now) {
  let live: ResponseData | undefined
  let snapshotKey = ''
  let checked = 0
  let queue: Promise<unknown> = Promise.resolve()
  const windows = new Map<RangeHours, Window>()

  function pulse() {
    const now = clock()
    // Avoid parsing the discovery payload once per tab during a burst.
    if (live && now >= checked && now - checked < 2000) return live
    const current = store.snapshot(now)
    checked = now
    const key = [current.asOf, current.discovery.asOf, current.discovery.state].join('/')
    if (live && snapshotKey === key) return live
    snapshotKey = key
    const response = { tag: randomUUID(), bytes: compress(JSON.stringify(current)) }
    live = response
    response.bytes.catch(() => { if (live === response) live = undefined })
    return response
  }

  function history(hours: RangeHours, base: string | null) {
    const now = clock()
    let slot = windows.get(hours)
    if (!slot || now - slot.checked >= 10000 || now < slot.checked) {
      const plan = store.selectHistory(hours, now)
      const latest = slot?.versions[0]
      if (!slot || !latest || plan.first !== latest.first || plan.keys.join() !== latest.keys.join()) {
        const versions = [{ ...plan, id: randomUUID() }, ...(slot?.versions ?? []).slice(0, 3)]
        slot = { checked: now, versions, responses: new Map() }
        windows.set(hours, slot)
      } else slot.checked = now
    }
    const [current] = slot.versions
    const prior = slot.versions.find(v => v.id === base)
    if (prior === current) return { version: current.id }
    const key = prior?.id ?? 'full'
    let response = slot.responses.get(key)
    if (!response) {
      const known = new Set(prior?.keys)
      const missing = current.keys.filter(k => !known.has(k))
      const order = prior ? current.keys.map(Math.abs) : undefined
      const bytes = queue.then(() => encode(store.historyPayloads(missing), current.first, order))
      const cache = slot.responses
      queue = bytes.catch(() => { cache.delete(key) })
      response = { tag: current.id + '-' + key, bytes }
      cache.set(key, response)
    }
    return { version: current.id, response }
  }
  return { pulse, history }
}
