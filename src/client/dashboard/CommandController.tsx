import { useMutation } from '@tanstack/react-query'
import { useRef } from 'react'
import type { DefinitionIdentity } from '../../shared/command-configuration'
import type { Defer } from '../../shared/defer'
import {
  LiveTerminalCollector, LiveTerminalControl, LiveTerminalLogic,
  type TerminalViewFns,
} from '../../shared/live-terminal'
import { useApi, type Api } from '../ApiProvider'
import { useDashboardData } from './DashboardData'
import { useRuns } from './RunData'
import { CommandHistory } from './CommandHistory'
import { CommandPanel } from './CommandPanel'
import type { DashboardLayout } from './model'

type Command = NonNullable<DashboardLayout['viewers'][number]['command']>

function conflict(error: unknown) {
  return error instanceof Error && 'data' in error && (error.data as { code?: string } | null)?.code === 'CONFLICT'
}

export function CommandController({ identity, definition, command }: {
  identity: string
  definition: DefinitionIdentity
  command: Command
}) {
  const { definitions, commands } = useApi()
  const { model, stale, markStale } = useDashboardData()
  const revision = model!.revision
  const { runs, launched, refresh, sourceFor } = useRuns()
  // commands.list preserves launch order, including completed runs.
  const history = runs.filter(({ definition: target }) =>
    target?.directory === definition.directory && target.projectId === definition.projectId &&
    target.fileId === definition.fileId && target.commandId === definition.commandId)
  const latest = history.at(-1)
  const source = latest && sourceFor(latest.id)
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
    onSuccess: refresh,
  })
  const requiresInputs = Object.keys(command.inputs ?? {}).length > 0
  const canRun = !requiresInputs && !stale && !launch.isPending
  const canStop = latest?.status === 'running' &&
    source?.getSnapshot().state !== 'completed' && !stop.isPending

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
  const fns: TerminalViewFns = {
    run: completion => submit('run', canRun, () => launch.mutateAsync({ definition, revision, inputs: {} }), completion),
    stop: completion => submit('stop', canStop, () => stop.mutateAsync(latest!.id), completion),
    write: (_, completion) => completion?.reject(new Error('Input is unavailable.')),
  }

  return <LiveTerminalControl>
    <LiveTerminalLogic fns={fns} />
    {source && <LiveTerminalCollector source={source} />}
    <CommandPanel identity={identity} title={command.title} requiresInputs={requiresInputs}
      history={<CommandHistory title={command.title} runs={history} />}
      latest={latest} canRun={canRun} canStop={canStop}
      launchError={launch.variables?.revision === revision && !conflict(launch.error) ? launch.error : null}
      stopError={stop.variables === latest?.id ? stop.error : null} />
  </LiveTerminalControl>
}
