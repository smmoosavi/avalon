import { DialogContent, DialogTitle, Stack, Typography } from '@mui/material'
import { CloseButton } from '../../shared/close-button'
import { Modal } from '../../shared/modal'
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
    <OpenButton size="small" aria-haspopup="dialog" aria-description={hasRunning ? 'Active runs' : undefined}>
      <RunningIndicator running={hasRunning} />
      History
      {runs.length > 1 && <Typography component="span" variant="caption" sx={{
        ml: 0.75, px: 0.75, borderRadius: 10, bgcolor: 'action.selected',
        fontWeight: 600, fontVariantNumeric: 'tabular-nums',
      }}>
        {runs.length}
      </Typography>}
    </OpenButton>
    <Modal fullWidth maxWidth="lg">
      <Stack direction="row" sx={{ alignItems: 'center', pr: 2 }}>
        <DialogTitle sx={{ flex: 1, overflowWrap: 'anywhere' }}>
          {title} history
        </DialogTitle>
        <CloseButton size="small">Close</CloseButton>
      </Stack>
      <DialogContent dividers sx={{ p: 0, height: runs.length ? '70vh' : 'auto' }}>
        {runs.length ? <RunHistoryTabs runs={runs} stopFor={stopFor} /> : <Typography sx={{ p: 3 }}>No runs yet.</Typography>}
      </DialogContent>
    </Modal>
  </OpenControl>
}
