import type { Server } from 'node:http'

export function observe(server: Server) {
  let requests = 0, errors = 0, limited = 0, aborted = 0, total = 0, peak = 0
  let cpu = process.cpuUsage()
  server.prependListener('request', (req, res) => {
    if (!req.url?.startsWith('/api/')) return
    const start = performance.now()
    res.once('close', () => {
      const elapsed = performance.now() - start
      requests++
      total += elapsed
      peak = Math.max(peak, elapsed)
      if (!res.writableFinished) aborted++
      else if (res.statusCode >= 500) errors++
      else if (res.statusCode === 429) limited++
    })
  })
  const timer = setInterval(() => {
    const usage = process.cpuUsage(cpu)
    cpu = process.cpuUsage()
    console.log(JSON.stringify({ event: 'api', at: new Date().toISOString(), requests,
      errors, limited, aborted, meanMs: Math.round(total / (requests || 1)), peakMs: Math.round(peak),
      rssBytes: process.memoryUsage.rss(), cpuMs: Math.round((usage.user + usage.system) / 1000),
      uptimeSeconds: Math.floor(process.uptime()) }))
    requests = errors = limited = aborted = total = peak = 0
  }, 60000)
  timer.unref()
  server.once('close', () => clearInterval(timer))
}
