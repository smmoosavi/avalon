import { createTRPCClient, httpBatchLink, httpSubscriptionLink, splitLink } from '@trpc/client'
import type { AppRouter } from '../server/router'
import { loadAccessToken } from './access'
import { checkApiResponse } from './response'
import { EventSource } from 'eventsource'

const token = loadAccessToken(window.location, {
  getItem: (key) => window.sessionStorage.getItem(key),
  setItem: (key, value) => window.sessionStorage.setItem(key, value),
}, (url) => window.history.replaceState(null, '', url))

const client = createTRPCClient<AppRouter>({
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

export const initialAccess = token ? 'present' : 'missing'

export const api = {
  definitions: {
    list: (signal: AbortSignal) => client.definitions.list.query(undefined, { signal }),
    reload: () => client.definitions.reload.mutate(),
  },
}
