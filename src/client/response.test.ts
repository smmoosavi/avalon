import { expect, test } from 'bun:test'
import { createTRPCClient, httpBatchLink } from '@trpc/client'
import type { AppRouter } from '../server/router'
import { checkApiResponse, InvalidTokenError } from './response'

test('tRPC reports a readable authentication error for a plain-text 401', async () => {
  const api = createTRPCClient<AppRouter>({
    links: [httpBatchLink({
      url: 'http://localhost/api/trpc',
      fetch: async () => {
        checkApiResponse(new Response('Unauthorized', { status: 401 }))
        throw new Error('Expected the unauthorized response to be rejected')
      },
    })],
  })
  const request = api.echo.mutate({ message: 'hello' })
  await expect(request).rejects.toMatchObject({ cause: expect.any(InvalidTokenError) })
  await expect(request).rejects.toThrow(
    'Unauthorized. Open the latest token URL printed in the terminal to connect.',
  )
})

test('handles plain-text and HTML HTTP failures without exposing parsing errors', () => {
  expect(() => checkApiResponse(new Response('Forbidden', { status: 403 })))
    .toThrow('Access denied. Open the app using the URL printed in the terminal.')
  expect(() => checkApiResponse(new Response('<h1>Bad Gateway</h1>', { status: 502 })))
    .toThrow('The server could not complete the request (HTTP 502).')
  expect(() => checkApiResponse(new Response('<h1>Wrong endpoint</h1>')))
    .toThrow('The server returned an unexpected response.')
})

test('preserves JSON responses, including structured tRPC validation errors', () => {
  for (const status of [200, 400, 500]) {
    const response = Response.json({ message: 'structured response' }, { status })
    expect(checkApiResponse(response)).toBe(response)
  }
})
