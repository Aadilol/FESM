import type { IncomingMessage, ServerResponse } from 'node:http'
import { promisify } from 'node:util'
import { gunzip } from 'node:zlib'
import { ranges, type RangeHours } from '../src/history.ts'
import { responseCache } from './cache.ts'
import type { openStore } from './store.ts'

const inflate = promisify(gunzip)

function acceptsGzip(header = '') {
  const encodings = header.toLowerCase().split(',').map(value => value.trim().split(/\s*;\s*/))
  const match = encodings.find(([name]) => name === 'gzip') ?? encodings.find(([name]) => name === '*')
  return !!match && (!match[1] || Number(match[1].split('=')[1]) > 0)
}

export function api(store: ReturnType<typeof openStore>, refreshOnRequest = false) {
  const cache = responseCache(store)
  let refreshing: Promise<void> | undefined
  return async function handle(req: IncomingMessage, res: ServerResponse, next: () => void) {
    const path = req.url?.split('?', 1)[0]
    if (path !== '/api/pulse' && path !== '/api/history' && path !== '/api/evolution' && path !== '/api/editions') return next()
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    if (req.method !== 'GET') {
      res.writeHead(405, { Allow: 'GET' }).end()
      return
    }
    try {
      if (path === '/api/editions') {
        const at = new URL(req.url!, 'http://localhost').searchParams.get('at')
        if (at !== null && !/^[1-9]\d{12}$/.test(at)) {
          res.writeHead(400).end('{"error":"Invalid edition"}')
          return
        }
        res.end(JSON.stringify(store.editions(Number(at))))
        return
      }
      if (path === '/api/evolution') {
        const params = new URL(req.url!, 'http://localhost').searchParams
        const event = params.get('event') ?? ''
        const at = Number(params.get('at'))
        if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(event) ||
            !Number.isSafeInteger(at) || at <= 0 || at > Date.now()) {
          res.writeHead(400).end('{"error":"Invalid event or time"}')
          return
        }
        res.end(JSON.stringify(store.evolution(event, at)))
        return
      }
      let response
      if (path === '/api/history') {
        const params = new URL(req.url!, 'http://localhost').searchParams
        const hours = Number(params.get('hours') ?? 24) as RangeHours
        if (!ranges.includes(hours)) {
          res.writeHead(400).end('{"error":"Invalid history range"}')
          return
        }
        const result = cache.history(hours, params.get('base'))
        res.setHeader('X-FESM-Version', result.version)
        if (!result.response) {
          res.writeHead(204).end()
          return
        }
        response = result.response
      } else {
        if (refreshOnRequest) {
          refreshing ??= store.refresh()
            .catch((error) => console.warn('Refresh failed', error))
            .finally(() => { refreshing = undefined })
        }
        response = cache.pulse()
      }
      const etag = 'W/"' + response.tag + '"'
      const compressed = await response.bytes
      const gzip = acceptsGzip(req.headers['accept-encoding'])
      res.setHeader('Vary', 'Accept-Encoding')
      res.setHeader('Cache-Control', 'private, no-cache')
      res.setHeader('ETag', etag)
      if (req.headers['if-none-match']?.split(',').some(v => ['*', etag, etag.slice(2)].includes(v.trim()))) {
        res.writeHead(304).end()
        return
      }
      const bytes = gzip ? compressed : await inflate(compressed)
      if (gzip) res.setHeader('Content-Encoding', 'gzip')
      res.setHeader('Content-Length', bytes.length)
      res.end(bytes)
    } catch (error) {
      console.error('API request failed', path, error)
      res.writeHead(503).end('{"error":"Data unavailable"}')
    }
  }
}
