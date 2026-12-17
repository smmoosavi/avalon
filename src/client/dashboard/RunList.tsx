import { OpenButton } from '../../shared/open-button'
import { OpenControl, OpenWireLogic } from '../../shared/open-wire'
import { ListDialog } from './ListDialog'
import { useRuns } from './RunData'
import { RunHistoryTabs } from './RunHistoryTabs'
import { useStopRun } from './useCommandActions'

export function RunList() {
  const { runs, loading, error } = useRuns()
  const stopFor = useStopRun()
  return <OpenControl>
    <OpenWireLogic />
    <OpenButton aria-haspopup="dialog" disabled={loading}>Runs</OpenButton>
    <ListDialog title="All runs" empty={runs.length ? null : error ? 'Could not load runs.' : 'No runs yet.'}>
      <RunHistoryTabs runs={runs} stopFor={stopFor} showTarget />
    </ListDialog>
  </OpenControl>
}
