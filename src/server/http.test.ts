import { describe, expect, test } from 'bun:test'
import { createRequestHandler } from './http'

const handleRequest = createRequestHandler()
const endpoint = 'http://localhost/api/trpc'

describe('tRPC HTTP API', () => {
  test('returns backend status', async () => {
    const response = await handleRequest(new Request(`${endpoint}/status`))
    expect(response.status).toBe(200)
    const body = await response.json()
    expect(body).toMatchObject({ result: { data: { name: 'Avalon', runtime: 'Bun' } } })
  })

  test('validates and echoes a message', async () => {
    const request = (message: string) => new Request(`${endpoint}/echo`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ message }),
    })
    const valid = await handleRequest(request('  hello  '))
    expect(await valid.json()).toEqual({ result: { data: { message: 'hello' } } })
    const invalid = await handleRequest(request('   '))
    expect(invalid.status).toBe(400)
    const oversized = await handleRequest(request('x'.repeat(201)))
    expect(oversized.status).toBe(400)
  })

  test('does not route unknown paths to the API', async () => {
    expect((await handleRequest(new Request('http://localhost/api/trpc-other'))).status).toBe(404)
  })
})
