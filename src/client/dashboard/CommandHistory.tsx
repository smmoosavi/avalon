import { Typography } from '@mui/material'
import { ListDialog } from './ListDialog'
import { OpenButton } from '../../shared/open-button'
import { OpenControl, OpenWireLogic } from '../../shared/open-wire'
import type { Run } from '../ApiProvider'
import { RunningIndicator } from './RunningIndicator'
import { RunHistoryTabs } from './RunHistoryTabs'
import type { StopForRun } from './useCommandActions'

export function CommandHistory({ title, runs, stopFor }: { title: string; runs: Run[]; stopFor: StopForRun }) {
  const hasRunning = runs.some(run => run.status === 'running')
  return <OpenControl>
    <OpenWireLogic />
    <OpenButton size="small" variant="text" title="View run history and full output" aria-haspopup="dialog" aria-description={hasRunning ? 'Active runs' : undefined}>
      <RunningIndicator running={hasRunning} />
      History
      {runs.length > 1 && <Typography component="span" variant="caption" sx={{
        ml: 0.75, px: 0.75, borderRadius: 10, bgcolor: 'action.selected',
        fontWeight: 600, fontVariantNumeric: 'tabular-nums',
      }}>
        {runs.length}
      </Typography>}
    </OpenButton>
    <ListDialog title={title + ' history'} empty={runs.length ? null : 'No runs yet.'}>
      <RunHistoryTabs runs={runs} stopFor={stopFor} />
    </ListDialog>
  </OpenControl>
}
