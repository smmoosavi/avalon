import { createContext, use, useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useApi } from '../ApiProvider'
import { dashboardModel, type Snapshot } from './model'

const queryKey = ['definitions', 'list']

function useDashboardQuery() {
  const { definitions } = useApi()
  const client = useQueryClient()
  const [staleRevision, setStaleRevision] = useState<string>()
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
    stale: !!snapshot.data && staleRevision === snapshot.data.revision,
    markStale(revision: string) {
      if (client.getQueryData<Snapshot>(queryKey)?.revision === revision) setStaleRevision(revision)
    },
    error: reload.error ?? snapshot.error,
    reload: reload.mutate,
    reloading: reload.isPending,
  }
}

const DashboardContext = createContext<ReturnType<typeof useDashboardQuery> | null>(null)

export function DashboardDataProvider({ children }: { children: ReactNode }) {
  const data = useDashboardQuery()
  return <DashboardContext value={data}>{children}</DashboardContext>
}

export function useDashboardData() {
  const data = use(DashboardContext)
  if (!data) throw new Error('DashboardDataProvider is required')
  return data
}
