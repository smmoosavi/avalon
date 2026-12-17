import { createContext, use, useState, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useApi, type Run } from '../ApiProvider'
import { useAccessErrorHandler } from '../AccessControl'
import { CommandOutputSource } from '../command-output'
import { useDashboardData } from './DashboardData'

const queryKey = ['commands', 'list']

function useRunData() {
  const { commands } = useApi()
  const checkAccess = useAccessErrorHandler()
  const client = useQueryClient()
  const { model } = useDashboardData()
  const [sources] = useState(() => new Map<string, CommandOutputSource>())
  const list = useQuery({
    queryKey,
    queryFn: ({ signal }) => commands.list(signal),
    enabled: !!model?.projects.length,
    retry: false,
    refetchInterval: 10_000,
  })

  function refresh() {
    void client.invalidateQueries({ queryKey })
  }

  function launched(id: string, definition: Run['definition']) {
    // Show a successful launch even if the following list fails.
    client.setQueryData<Run[]>(queryKey, (runs = []) => runs.some(run => run.id === id) ? runs :
      [...runs, { id, definition, status: 'running', error: null, exitCode: null, signal: null }])
    refresh()
  }

  function stopping(id: string) {
    client.setQueryData<Run[]>(queryKey, runs => runs?.map(run => run.id === id && run.status === 'running'
      ? { ...run, status: 'stopping' } : run))
    refresh()
  }

  function sourceFor(id: string) {
    const existing = sources.get(id)
    if (existing) return existing
    const source = new CommandOutputSource({
      subscribe: (input, observer) => commands.output.subscribe(input, {
        ...observer,
        onError(error) {
          checkAccess(error)
          observer.onError(error)
        },
        onData(event) {
          observer.onData(event)
          if (event.data.type === 'exit') {
            const { exitCode, signal } = event.data
            client.setQueryData<Run[]>(queryKey, runs => runs?.map(run => run.id === id
              ? { ...run, status: 'exited', exitCode, signal } : run))
            refresh()
          }
        },
      }),
    }, id)
    sources.set(id, source)
    return source
  }

  return { runs: list.data ?? [], error: list.error, refresh, launched, stopping, sourceFor }
}

const RunContext = createContext<ReturnType<typeof useRunData> | null>(null)

export function RunDataProvider({ children }: { children: ReactNode }) {
  const data = useRunData()
  return <RunContext value={data}>{children}</RunContext>
}

export function useRuns() {
  const data = use(RunContext)
  if (!data) throw new Error('RunDataProvider is required')
  return data
}
