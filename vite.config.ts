import { defineConfig, type ViteDevServer, type PreviewServer } from 'vite'
import { requireLocalRuntime } from './server/runtime.ts'
import { openStore } from './server/store.ts'
import { ranges, type RangeHours } from './src/history.ts'

function connect(server: ViteDevServer | PreviewServer) {
  requireLocalRuntime()
  const store = openStore(true)
  server.httpServer?.once('close', () => void store.close())
  server.middlewares.use('/api/history', (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Content-Type', 'application/json')
    if (req.method !== 'GET') {
      res.writeHead(405).end()
      return
    }
    const hours = Number(
      new URL(req.url ?? '/', 'http://localhost').searchParams.get('hours') ?? 24,
    ) as RangeHours
    if (!ranges.includes(hours)) {
      res.writeHead(400).end()
      return
    }
    const current = store.snapshot()
    res.end(JSON.stringify(store.archive(hours, current.asOf)))
  })
  server.middlewares.use('/api/pulse', (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Content-Type', 'application/json')
    if (req.method !== 'GET') {
      res.writeHead(405).end()
      return
    }
    // Trigger only due feeds. Slow providers never block the cached response.
    void store.refresh().catch((error) => console.warn('Refresh failed', error))
    res.end(JSON.stringify(store.snapshot()))
  })
}
export default defineConfig({
  server: {
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.murmur*/**'] },
    watch: { ignored: ['**/.murmur*/**'] },
  },
  plugins: [{ name: 'fesm-feed', configureServer: connect, configurePreviewServer: connect }],
})
