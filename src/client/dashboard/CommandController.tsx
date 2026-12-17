import type { DefinitionIdentity } from '../../shared/command-configuration'
import { LiveTerminalCollector, LiveTerminalControl, LiveTerminalLogic } from '../../shared/live-terminal'
import { useCommandActions } from './useCommandActions'
import { useRuns } from './RunData'
import { CommandHistory } from './CommandHistory'
import { CommandPanel } from './CommandPanel'
import type { DashboardLayout } from './model'

type Command = NonNullable<DashboardLayout['viewers'][number]['command']>

export function CommandController({ identity, definition, command }: {
  identity: string
  definition: DefinitionIdentity
  command: Command
}) {
  const { runs, sourceFor } = useRuns()
  // commands.list preserves launch order, including completed runs.
  const history = runs.filter(({ definition: target }) =>
    target?.directory === definition.directory && target.projectId === definition.projectId &&
    target.fileId === definition.fileId && target.commandId === definition.commandId)
  const latest = history.at(-1)
  const source = latest && sourceFor(latest.id)
  const requiresInputs = Object.keys(command.inputs ?? {}).length > 0
  const { fns, stopFor, ...actions } = useCommandActions(definition, requiresInputs, latest, source)

  return <LiveTerminalControl>
    <LiveTerminalLogic fns={fns} />
    {source && <LiveTerminalCollector source={source} />}
    <CommandPanel identity={identity} title={command.title} requiresInputs={requiresInputs}
      history={<CommandHistory title={command.title} runs={history} stopFor={stopFor} />}
      latest={latest} {...actions} />
  </LiveTerminalControl>
}
