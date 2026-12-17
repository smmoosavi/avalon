import { createContext, use, useState, type ReactNode } from 'react'
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ActiveConfiguration } from '../server/configuration/active'
import { useAccessErrorHandler } from './AccessControl'

export interface Api {
  definitions: {
    list(signal: AbortSignal): Promise<ActiveConfiguration['current']>
    reload(): ReturnType<ActiveConfiguration['reload']>
  }
}

const ApiContext = createContext<Api | null>(null)

export function useApi() {
  const api = use(ApiContext)
  if (!api) throw new Error('ApiProvider is required')
  return api
}

function createQueryClient(onError: (error: unknown) => void) {
  return new QueryClient({
    queryCache: new QueryCache({ onError }),
    mutationCache: new MutationCache({ onError }),
  })
}

export function ApiProvider({ api, children }: { api: Api; children: ReactNode }) {
  const onError = useAccessErrorHandler()
  const [client] = useState(() => createQueryClient(onError))
  return <ApiContext value={api}>
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  </ApiContext>
}
