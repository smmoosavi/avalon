import { createTRPCClient, httpBatchLink, httpSubscriptionLink, splitLink } from '@trpc/client'
import { EventSource } from 'eventsource'
import type { AppRouter } from '../server/router'
import type { Session } from '../server/session'

export function connect(session: Session) {
  const url = session.url + 'api/trpc'
  const headers = { Authorization: 'Bearer ' + session.token }
  return createTRPCClient<AppRouter>({ links: [splitLink({
    condition: operation => operation.type === 'subscription',
    true: httpSubscriptionLink({
      url, EventSource,
      eventSourceOptions: { fetch: (url, init) => fetch(url, { ...init, headers: { ...init.headers, ...headers } }) },
    }),
    false: httpBatchLink({ url, headers, maxURLLength: 2048 }),
  })] })
}

export type Client = ReturnType<typeof connect>
