import type { IncomingMessage, ServerResponse } from 'node:http'
import { isIP } from 'node:net'

export function headers(res: ServerResponse) {
  res.setHeader('Content-Security-Policy', [
    "default-src 'none'", "base-uri 'none'", "frame-ancestors 'none'", "form-action 'none'",
    "script-src 'self'", "style-src 'self'", "style-src-attr 'unsafe-inline'",
    "connect-src 'self'", "font-src 'self' data:", "img-src 'self' https: data:",
  ].join('; '))
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()')
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('Cache-Control', 'no-store')
}

// One token per second, with room for startup polling and shared networks.
export function apiBudget(trustCaddy: boolean, clock = Date.now) {
  const clients = new Map<string, { tokens: number; at: number }>()
  const burst = 120
  return (req: IncomingMessage) => {
    const forwarded = req.headers['x-fesm-client']
    const address = trustCaddy && typeof forwarded === 'string' && isIP(forwarded)
      ? forwarded : req.socket.remoteAddress ?? 'unknown'
    const now = clock()
    const bucket = clients.get(address)
    const tokens = bucket ? Math.min(burst, bucket.tokens + Math.max(0, now - bucket.at) / 1000) : burst
    if (tokens < 1) return false
    clients.delete(address)
    if (clients.size >= 10000) clients.delete(clients.keys().next().value!)
    clients.set(address, { tokens: tokens - 1, at: now })
    return true
  }
}
