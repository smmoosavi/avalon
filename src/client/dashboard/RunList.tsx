import type { Run } from '../ApiProvider'
import { OpenButton } from '../../shared/open-button'
import { OpenControl, OpenWireLogic } from '../../shared/open-wire'
import { useDashboardData } from './DashboardData'
import { ListDialog } from './ListDialog'
import { useRuns } from './RunData'
import { RunHistoryTabs } from './RunHistoryTabs'
import { useStopRun } from './useCommandActions'

export function RunList() {
  const { runs, loading, error } = useRuns()
  const { model } = useDashboardData()
  const titles = new Map(model?.commands.map(({ definition, command }) => [
    [definition.projectId, definition.fileId, definition.commandId].join('/'), command.title,
  ]))
  const mixedDirectories = runs.some(run => run.definition && run.definition.directory !== model?.directory)
  const stopFor = useStopRun()

  function targetFor(run: Run) {
    if (!run.definition) return { title: 'Raw run ' + run.id }
    const { projectId, fileId, commandId, directory } = run.definition
    const identity = [projectId, fileId, commandId].join('/')
    const current = directory === model?.directory
    const title = current ? titles.get(identity) : undefined
    // Older runs can outlive a configuration. Never borrow a title from another workspace.
    if (title) return { title, identity }
    return { title: commandId, identity: current && !mixedDirectories ? identity : identity + ' (' + directory + ')' }
  }

  return <OpenControl>
    <OpenWireLogic />
    <OpenButton aria-haspopup="dialog" disabled={loading}>Runs</OpenButton>
    <ListDialog title="All runs" empty={runs.length ? null : error ? 'Could not load runs.' : 'No runs yet.'}>
      <RunHistoryTabs runs={runs} stopFor={stopFor} targetFor={targetFor} />
    </ListDialog>
  </OpenControl>
}
