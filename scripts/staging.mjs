import { createServer } from 'vite'

process.env.FESM_ENV = 'staging'
const server = await createServer({
  mode: 'staging',
  cacheDir: 'node_modules/.vite-staging',
  server: { host: '127.0.0.1', port: 5174, strictPort: true },
})
await server.listen()
console.log('FESM local staging')
server.printUrls()
