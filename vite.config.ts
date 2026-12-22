import { publicPages } from './server/public.ts'
import { defineConfig, type ViteDevServer, type PreviewServer } from 'vite'
import { requireLocalRuntime } from './server/runtime.ts'
import { openStore } from './server/store.ts'
import { api } from './server/api.ts'

function connect(server: ViteDevServer | PreviewServer) {
  requireLocalRuntime()
  const store = openStore(true)
  server.httpServer?.once('close', () => void store.close())
  const render = publicPages(store, process.env.FESM_PUBLIC_ORIGIN ?? '', process.env.FESM_CONTACT)
  server.middlewares.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next()
    const page = render(req.url ?? '')
    if (!page) return next()
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    res.end(page)
  })
  server.middlewares.use(api(store, true))
}
export default defineConfig({
  server: {
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.murmur*/**', '**/backups/**', '**/*.sqlite*', '**/*.partial*'] },
    watch: { ignored: ['**/.murmur*/**', '**/backups/**', '**/*.sqlite*', '**/*.partial*'] },
  },
  plugins: [{ name: 'fesm-feed', configureServer: connect, configurePreviewServer: connect }],
})
