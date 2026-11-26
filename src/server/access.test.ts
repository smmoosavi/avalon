import { describe, expect, test } from 'bun:test'
import { createAccessGuard } from './access'
import { createServer } from './http'

const token = 'a'.repeat(64)
const origin = 'http://127.0.0.1:3000'
const devOrigin = 'http://127.0.0.1:5173'
const guard = createAccessGuard(token, [devOrigin])
const request = (path: string, headers: Record<string, string> = {}) => new Request(`${origin}${path}`, {
  headers: { Host: '127.0.0.1:3000', Authorization: `Bearer ${token}`, ...headers },
})

describe('local access guard', () => {
  test('requires a matching bearer token on every API path', () => {
    for (const path of ['/api', '/api/trpc/status', '/api/missing']) {
      for (const value of ['', 'Bearer wrong', `Basic ${token}`]) {
        const response = guard.protect(request(path, { Authorization: value }), origin)
        expect(response?.status).toBe(401)
        expect(response?.headers.get('Cache-Control')).toBe('no-store')
      }
      expect(guard.protect(request(path), origin)).toBeNull()
    }
    expect(guard.protect(request('/', { Authorization: '' }), origin)).toBeNull()
  })

  test('rejects foreign hosts, origins, and cross-site requests even with a valid token', () => {
    const cases: Record<string, string>[] = [
      { Host: 'evil.example:3000' },
      { Origin: 'https://evil.example' },
      { Origin: `${origin}/` },
      { Origin: 'null' },
      { 'Sec-Fetch-Site': 'cross-site' },
    ]
    for (const headers of cases) {
      expect(guard.protect(request('/api/trpc/status', headers), origin)?.status).toBe(403)
    }
    expect(guard.protect(new Request('http://evil.example/api/trpc/status'), origin)?.status).toBe(403)
    expect(guard.protect(request('/'), 'http://0.0.0.0:3000')?.status).toBe(403)
  })

  test('allows the server origin and configured Vite origin', () => {
    for (const allowed of [origin, devOrigin]) {
      expect(guard.protect(request('/api/trpc/status', { Origin: allowed }), origin)).toBeNull()
    }
    expect(createAccessGuard(token).protect(request('/', { Origin: devOrigin }), origin)?.status).toBe(403)
  })

  test('generates a fresh random token by default', () => {
    const first = createAccessGuard().token
    expect(first).toMatch(/^[a-f0-9]{64}$/)
    expect(createAccessGuard().token).not.toBe(first)
  })

  test('protects the actual HTTP listener while allowing the frontend to load', async () => {
    const instance = createServer({ port: 0, assets: { '/index.html': { content: btoa('<h1>App</h1>'), type: 'text/html' } } })
    try {
      const page = await fetch(instance.server.url)
      expect(page.status).toBe(200)
      expect(page.headers.get('Referrer-Policy')).toBe('no-referrer')
      expect((await fetch(new URL('/api/trpc/status', instance.server.url))).status).toBe(401)
      const authenticated = await fetch(new URL('/api/trpc/status', instance.server.url), {
        headers: { Authorization: `Bearer ${instance.token}` },
      })
      expect(authenticated.status).toBe(200)
      expect(authenticated.headers.get('Cache-Control')).toBe('no-store')
      expect(authenticated.headers.get('Access-Control-Allow-Origin')).toBeNull()
    } finally {
      await instance.server.stop(true)
    }
  })
})
