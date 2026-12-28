Object.assign(process.env, {
  FESM_ENV: 'staging', FESM_LOCAL_STAGE: '1', HOST: '127.0.0.1', PORT: '8081',
  FESM_PUBLIC_ORIGIN: '', FESM_TRUST_CADDY: '',
  FESM_LOCAL_COLLECT: process.argv.includes('--collect') ? '1' : '',
  FESM_LOCAL_OPEN_BROWSER: process.platform === 'win32' && process.argv.includes('--open') ? '1' : '',
})
await import('../server/start.ts')
