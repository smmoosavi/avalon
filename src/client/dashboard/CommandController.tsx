import { useMutation } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import type { DefinitionIdentity } from '../../shared/command-configuration'
import type { Defer } from '../../shared/defer'
import {
  LiveTerminalCollector, LiveTerminalControl, LiveTerminalLogic,
  type TerminalOutputSource, type TerminalViewFns,
} from '../../shared/live-terminal'
import { useApi, type Api } from '../ApiProvider'
import { useDashboardData } from './DashboardData'
import { useRuns } from './RunData'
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
  const [selection, setSelection] = useState<{ id: string; source: TerminalOutputSource }>()
  const select = (id: string) => setSelection(id ? { id, source: sourceFor(id) } : undefined)
  const matching = runs.filter(({ definition: target }) =>
    target?.directory === definition.directory && target.projectId === definition.projectId &&
    target.fileId === definition.fileId && target.commandId === definition.commandId)
  const selected = matching.find(run => run.id === selection?.id)
  const launch = useMutation({
    mutationFn: (request: Parameters<Api['definitions']['launch']>[0]) => definitions.launch(request),
    networkMode: 'always',
    retry: false,
    onSuccess: ({ id }, request) => {
      launched(id, request.definition)
      select(id)
    },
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
  const canStop = !!selection && (!selected || selected.status === 'running') &&
    selection.source.getSnapshot().state !== 'completed' && !stop.isPending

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
    stop: completion => submit('stop', canStop, () => stop.mutateAsync(selection!.id), completion),
    write: (_, completion) => completion?.reject(new Error('Input is unavailable.')),
  }

  return <LiveTerminalControl>
    <LiveTerminalLogic fns={fns} />
    {selection && <LiveTerminalCollector source={selection.source} />}
    <CommandPanel identity={identity} title={command.title} requiresInputs={requiresInputs}
      runs={matching} selected={selected} id={selection?.id} select={select} canRun={canRun} canStop={canStop}
      launchError={launch.variables?.revision === revision && !conflict(launch.error) ? launch.error : null}
      stopError={stop.variables === selection?.id ? stop.error : null} />
  </LiveTerminalControl>
}
