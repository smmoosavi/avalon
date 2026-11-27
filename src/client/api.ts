import { createTRPCClient, httpBatchLink, httpSubscriptionLink, splitLink } from '@trpc/client'
import type { AppRouter } from '../server/router'
import { loadAccessToken } from './access'
import { checkApiResponse } from './response'
import { EventSource } from 'eventsource'

export const token = loadAccessToken(window.location, {
  getItem: (key) => window.sessionStorage.getItem(key),
  setItem: (key, value) => window.sessionStorage.setItem(key, value),
}, (url) => window.history.replaceState(null, '', url))

export const api = createTRPCClient<AppRouter>({
  links: [splitLink({
    condition: (operation) => operation.type === 'subscription',
    true: httpSubscriptionLink({
      url: '/api/trpc',
      EventSource,
      eventSourceOptions: {
        fetch: (url, init) => fetch(url, {
          ...init,
          headers: { ...init.headers, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        }),
      },
    }),
    false: httpBatchLink({
      url: '/api/trpc',
      fetch: async (input, init) => checkApiResponse(await fetch(input, init)),
      headers: () => token ? { Authorization: `Bearer ${token}` } : {},
    }),
  })],
})
