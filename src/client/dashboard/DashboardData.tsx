import { createContext, use, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ActiveConfiguration } from '../../server/configuration/active'
import { dashboardModel, type Snapshot } from './model'

export interface Definitions {
  list(signal: AbortSignal): Promise<Snapshot>
  reload(): ReturnType<ActiveConfiguration['reload']>
}

const queryKey = ['definitions', 'list']

function useDashboardQuery(definitions: Definitions) {
  const client = useQueryClient()
  const snapshot = useQuery({
    queryKey,
    queryFn: ({ signal }) => definitions.list(signal),
    select: dashboardModel,
    retry: false,
    staleTime: Infinity,
  })
  const reload = useMutation({
    mutationFn: async () => {
      const result = await definitions.reload()
      if (!result.ok) {
        throw new Error(result.errors.map(({ filename, line, column, path, message }) => {
          const location = [filename, line, column].filter(value => value != null).join(':')
          return [location, path.join('.'), message].filter(Boolean).join(' — ')
        }).join('\n'))
      }
      // A pending initial list would otherwise be reused even by refetch().
      await client.cancelQueries({ queryKey })
      await snapshot.refetch()
    },
  })

  return {
    model: snapshot.data,
    error: reload.error ?? snapshot.error,
    reload: reload.mutate,
    reloading: reload.isPending,
  }
}

const DashboardContext = createContext<ReturnType<typeof useDashboardQuery> | null>(null)

export function DashboardDataProvider({ definitions, children }: { definitions: Definitions; children: ReactNode }) {
  const data = useDashboardQuery(definitions)
  return <DashboardContext value={data}>{children}</DashboardContext>
}

export function useDashboardData() {
  const data = use(DashboardContext)
  if (!data) throw new Error('DashboardDataProvider is required')
  return data
}
