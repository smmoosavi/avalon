import type { CommandInfo } from '../server/commands/manager'
import type { groupedCommands } from './groups'

export type Model = ReturnType<typeof groupedCommands>
export type Run = CommandInfo & { command: number; number: number }
type Runs = { all: Run[]; runningFirst: Run[]; byCommand: Run[][] }

export function indexRuns(model: Model, list: CommandInfo[], previous?: Runs): Runs {
  const byCommand = model.entries.map((): Run[] => [])
  const all: Run[] = []
  for (const info of list) {
    const def = info.definition
    if (!def) continue
    const command = model.entries.findIndex(({ definition: key }) => key.projectId === def.projectId &&
      key.fileId === def.fileId && key.commandId === def.commandId)
    if (command < 0) continue
    const number = byCommand[command].length + 1
    const old = previous?.all[previous.all.length - 1 - all.length]
    const run = old?.id === info.id && old.status === info.status && old.exitCode === info.exitCode
      ? old : { ...info, command, number }
    byCommand[command].push(run)
    all.push(run)
  }
  for (const items of byCommand) items.reverse()
  // Keep chronological indexing for polling, numbering and configuration reloads.
  all.reverse()
  const runningFirst = all.filter(run => run.status === 'running').concat(all.filter(run => run.status !== 'running'))
  return { all, runningFirst, byCommand }
}
