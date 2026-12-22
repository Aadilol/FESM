import { parentPort, workerData } from 'node:worker_threads'
import { gunzipSync, gzipSync } from 'node:zlib'
import { pack, type Moment } from '../src/history.ts'

// Each job receives only immutable compressed rows, never a database handle.
const { rows, first, order } = workerData
const frames = rows.map((row: Uint8Array) => JSON.parse(gunzipSync(row).toString()) as Moment)
const body = JSON.stringify({ ...pack(frames, first), order })
const bytes = gzipSync(body, { level: 4 })
parentPort!.postMessage(bytes)
