import { isIP } from 'node:net'

// Article links are displayed to readers. Only configured feed and profile endpoints
// are fetched by the server.
export function publicLink(url: URL) {
  const host = url.hostname.replace(/\.$/, '')
  return (url.protocol === 'https:' || url.protocol === 'http:') &&
    !url.username && !url.password && !url.port && url.href.length <= 4096 &&
    host.includes('.') && !host.startsWith('[') && !isIP(host) &&
    !/\.(localhost|local|internal|lan|home|arpa)$/.test(host)
}

// Only surface fixed descriptions. Network errors may contain private request details.
export function feedFailure(error: unknown) {
  if (!(error instanceof Error)) return 'Feed unavailable'
  if (error.name === 'TimeoutError') return 'Timed out'
  if (/^HTTP [0-9]{3}$/.test(error.message)) return error.message
  switch (error.message) {
    case 'Unapproved source destination': return 'Redirect blocked'
    case 'Too many source redirects': return 'Too many redirects'
    case 'Missing source destination': return 'Missing redirect address'
    case 'Response too large': return 'Feed too large'
    case 'Unexpected format':
    case 'Unexpected feed format': return 'Unexpected feed format'
    case 'No valid items': return 'No valid posts'
    default: return 'Feed unavailable'
  }
}

export async function sourceFetch(input: string, options: RequestInit) {
  const origin = new URL(input)
  let url = origin
  for (let redirects = 0; redirects <= 3; redirects++) {
    if (url.protocol !== 'https:' || !publicLink(url) ||
        url.hostname.replace(/^www\./, '') !== origin.hostname.replace(/^www\./, ''))
      throw Error('Unapproved source destination')
    const res = await fetch(url.href, { ...options, redirect: 'manual' })
    if (![301, 302, 303, 307, 308].includes(res.status)) return res
    await res.body?.cancel()
    const target = res.headers.get('location')
    if (!target) throw Error('Missing source destination')
    url = new URL(target, url)
  }
  throw Error('Too many source redirects')
}

export async function boundedText(res: Response, limit: number) {
  if (!res.body) throw Error('Missing response body')
  const decoder = new TextDecoder()
  let bytes = 0, text = ''
  for await (const chunk of res.body) {
    if ((bytes += chunk.byteLength) > limit) throw Error('Response too large')
    text += decoder.decode(chunk, { stream: true })
  }
  return text + decoder.decode()
}
