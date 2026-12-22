import { readFileSync, readdirSync } from 'node:fs'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { api } from './api.ts'
import type { openStore } from './store.ts'

export function settings(env: NodeJS.ProcessEnv) {
  const { FESM_ENV, HOST = '127.0.0.1', PORT = '8080' } = env
  if (FESM_ENV !== 'production' && FESM_ENV !== 'staging')
    throw Error('Set FESM_ENV to staging or production before starting the server')
  if (!/^\d+$/.test(PORT) || Number(PORT) < 1 || Number(PORT) > 65535)
    throw Error('PORT must be between 1 and 65535')
  if (!['127.0.0.1', '0.0.0.0', '::1', '::'].includes(HOST))
    throw Error('HOST must be a loopback or wildcard IP address')
  return { host: HOST, port: Number(PORT) }
}

const types = {
  js: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
  woff2: 'font/woff2',
}

// Load the small build once. Requests never resolve paths against the filesystem.
export function loadSite(root: string) {
  const files = new Map<string, { body: Buffer; type: string; immutable: boolean }>()
  function add(path: string, type: string, immutable = false) {
    files.set(path, { body: readFileSync(join(root, path)), type, immutable })
  }
  add('/index.html', 'text/html; charset=utf-8')
  add('/fesm.svg', 'image/svg+xml')
  for (const entry of readdirSync(join(root, 'assets'), { withFileTypes: true })) {
    const match = /^[\w-]+-[\w-]{8}\.(js|css|woff2)$/.exec(entry.name)
    if (entry.isFile() && match)
      add('/assets/' + entry.name, types[match[1] as keyof typeof types], true)
  }
  const html = files.get('/index.html')!.body.toString()
  const assets = Array.from(html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g), m => m[1])
  if (!assets.some(path => path.endsWith('.js')) || assets.some(path => !files.has(path)))
    throw Error('Incomplete frontend. Run npm run build before starting FESM.')
  return files
}

export function webServer(store: ReturnType<typeof openStore>, files: ReturnType<typeof loadSite>) {
  const handle = api(store)
  return createServer({ headersTimeout: 10000, requestTimeout: 15000 }, (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('X-Frame-Options', 'DENY')
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
    res.setHeader('Cache-Control', 'no-store')
    const path = req.url?.split('?', 1)[0]
    handle(req, res, () => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405, { Allow: 'GET, HEAD' }).end()
        return
      }
      if (path === '/healthz') {
        let ok = false
        try { ok = store.healthy() } catch (error) { console.error('Health check failed', error) }
        res.writeHead(ok ? 200 : 503, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ status: ok ? 'ok' : 'unavailable' }))
        return
      }
      const file = files.get(path === '/' ? '/index.html' : path ?? '')
      if (!file) {
        res.writeHead(404).end()
        return
      }
      res.writeHead(200, {
        'Content-Type': file.type,
        'Content-Length': file.body.length,
        'Cache-Control': file.immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
      })
      res.end(req.method === 'HEAD' ? undefined : file.body)
    })
  })
}
