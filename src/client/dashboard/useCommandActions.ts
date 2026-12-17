import { useMutation } from '@tanstack/react-query'
import { useRef } from 'react'
import type { DefinitionIdentity } from '../../shared/command-configuration'
import type { Defer } from '../../shared/defer'
import type { TerminalOutputSource, TerminalViewFns } from '../../shared/live-terminal'
import { useApi, type Api, type Run } from '../ApiProvider'
import { useDashboardData } from './DashboardData'
import { useRuns } from './RunData'

function conflict(error: unknown) {
  return error instanceof Error && 'data' in error && (error.data as { code?: string } | null)?.code === 'CONFLICT'
}

export function useCommandActions(definition: DefinitionIdentity, requiresInputs: boolean,
  latest?: Run, source?: TerminalOutputSource) {
  const { definitions, commands } = useApi()
  const { model, stale, markStale } = useDashboardData()
  const revision = model!.revision
  const { launched, stopping } = useRuns()
  const launch = useMutation({
    mutationFn: (request: Parameters<Api['definitions']['launch']>[0]) => definitions.launch(request),
    networkMode: 'always',
    retry: false,
    onSuccess: ({ id }, request) => launched(id, request.definition),
    onError: (error, request) => {
      if (conflict(error)) markStale(request.revision)
    },
  })
  const stop = useMutation({
    mutationFn: (id: string) => commands.stop({ id }),
    networkMode: 'always',
    retry: false,
    onSuccess: (_, id) => stopping(id),
  })
  const canRun = !requiresInputs && !stale && !launch.isPending

  // Wire requests may arrive twice before React renders the disabled button.
  const pending = useRef(new Set<string>())
  function submit(action: string, enabled: boolean, request: () => Promise<unknown>, completion?: Defer<void>) {
    if (!enabled || pending.current.has(action)) {
      completion?.reject(new Error('Action unavailable.'))
      return
    }
    pending.current.add(action)
    void request().then(() => completion?.resolve(), error => completion?.reject(error))
      .finally(() => pending.current.delete(action))
  }
  function stopFor(run?: Run, output?: TerminalOutputSource) {
    const canStop = run?.status === 'running' && output?.getSnapshot().state !== 'completed' && !stop.isPending
    return {
      canStop,
      stopError: stop.variables === run?.id ? stop.error : null,
      stop: (completion?: Defer<void>) => submit('stop', canStop, () => stop.mutateAsync(run!.id), completion),
    }
  }

  const current = stopFor(latest, source)
  const fns: TerminalViewFns = {
    run: completion => submit('run', canRun, () => launch.mutateAsync({ definition, revision, inputs: {} }), completion),
    stop: current.stop,
    write: (_, completion) => completion?.reject(new Error('Input is unavailable.')),
  }

  return {
    fns, canRun, stopFor, canStop: current.canStop,
    launchError: launch.variables?.revision === revision && !conflict(launch.error) ? launch.error : null,
    stopError: current.stopError,
  }
}

export type StopForRun = ReturnType<typeof useCommandActions>['stopFor']
