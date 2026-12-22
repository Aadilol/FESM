import { defineConfig, type ViteDevServer, type PreviewServer } from 'vite'
import { requireLocalRuntime } from './server/runtime.ts'
import { openStore } from './server/store.ts'
import { api } from './server/api.ts'

function connect(server: ViteDevServer | PreviewServer) {
  requireLocalRuntime()
  const store = openStore(true)
  server.httpServer?.once('close', () => void store.close())
  server.middlewares.use(api(store, true))
}
export default defineConfig({
  server: {
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.murmur*/**', '**/backups/**', '**/*.sqlite*', '**/*.partial*'] },
    watch: { ignored: ['**/.murmur*/**', '**/backups/**', '**/*.sqlite*', '**/*.partial*'] },
  },
  plugins: [{ name: 'fesm-feed', configureServer: connect, configurePreviewServer: connect }],
})
