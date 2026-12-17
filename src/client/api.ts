import type { Api } from './ApiProvider'
import { createTRPCClient, httpBatchLink, httpSubscriptionLink, splitLink } from '@trpc/client'
import type { AppRouter } from '../server/router'
import { loadAccessToken } from './access'
import { checkApiResponse } from './response'
import { EventSource } from 'eventsource'

const token = loadAccessToken(window.location, {
  getItem: (key) => window.sessionStorage.getItem(key),
  setItem: (key, value) => window.sessionStorage.setItem(key, value),
}, (url) => window.history.replaceState(null, '', url))

export const initialAccess = token ? 'present' : 'missing'

export function createApi(rejectToken: () => void): Api {
  const client = createTRPCClient<AppRouter>({
    links: [splitLink({
      condition: (operation) => operation.type === 'subscription',
      true: httpSubscriptionLink({
        url: '/api/trpc',
        EventSource,
        eventSourceOptions: {
          fetch: async (url, init) => {
            const response = await fetch(url, {
              ...init,
              headers: { ...init.headers, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
            })
            if (response.status === 401) rejectToken()
            return response
          },
        },
      }),
      false: httpBatchLink({
        url: '/api/trpc',
        fetch: async (input, init) => checkApiResponse(await fetch(input, init)),
        headers: () => token ? { Authorization: `Bearer ${token}` } : {},
      }),
    })],
  })

  return {
    definitions: {
      list: (signal: AbortSignal) => client.definitions.list.query(undefined, { signal }),
      launch: input => client.definitions.launch.mutate(input),
      reload: () => client.definitions.reload.mutate(),
    },
    commands: {
      list: signal => client.commands.list.query(undefined, { signal }),
      stop: input => client.commands.stop.mutate(input),
      output: client.commands.output,
    },
  }
}
