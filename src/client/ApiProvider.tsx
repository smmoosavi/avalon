import { createContext, use, useState, type ReactNode } from 'react'
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ActiveConfiguration } from '../server/configuration/active'
import type { CommandInfo } from '../server/commands/manager'
import type { DefinitionIdentity } from '../shared/command-configuration'
import type { CommandOutputSource } from './command-output'
import { useAccessErrorHandler } from './AccessControl'

export type Run = Pick<CommandInfo, 'id' | 'definition' | 'status' | 'exitCode' | 'signal' | 'error'> &
  Partial<Pick<CommandInfo, 'startedAt'>>

export interface Api {
  definitions: {
    list(signal: AbortSignal): Promise<ActiveConfiguration['current']>
    launch(input: { definition: DefinitionIdentity; revision: string; inputs: Record<string, string> }): Promise<{ id: string }>
    reload(): ReturnType<ActiveConfiguration['reload']>
  }
  commands: {
    list(signal: AbortSignal): Promise<Run[]>
    stop(input: { id: string }): Promise<{ ok: boolean }>
    output: ConstructorParameters<typeof CommandOutputSource>[0]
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
