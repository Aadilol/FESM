import type { IncomingMessage, ServerResponse } from 'node:http'
import { ranges, type RangeHours } from '../src/history.ts'
import type { openStore } from './store.ts'

export function api(store: ReturnType<typeof openStore>, refreshOnRequest = false) {
  let refreshing: Promise<void> | undefined
  return function handle(req: IncomingMessage, res: ServerResponse, next: () => void) {
    const path = req.url?.split('?', 1)[0]
    if (path !== '/api/pulse' && path !== '/api/history') return next()
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    if (req.method !== 'GET') {
      res.writeHead(405, { Allow: 'GET' }).end()
      return
    }
    try {
      if (path === '/api/history') {
        const hours = Number(new URL(req.url!, 'http://localhost').searchParams.get('hours') ?? 24) as RangeHours
        if (!ranges.includes(hours)) {
          res.writeHead(400).end('{"error":"Invalid history range"}')
          return
        }
        res.end(JSON.stringify(store.archive(hours, store.snapshot().asOf)))
      } else {
        if (refreshOnRequest) {
          refreshing ??= store.refresh()
            .catch((error) => console.warn('Refresh failed', error))
            .finally(() => { refreshing = undefined })
        }
        res.end(JSON.stringify(store.snapshot()))
      }
    } catch (error) {
      console.error('API request failed', path, error)
      res.writeHead(503).end('{"error":"Data unavailable"}')
    }
  }
}
