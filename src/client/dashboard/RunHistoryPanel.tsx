import { useRef } from 'react'
import { Alert, Box, Button, Stack, Typography } from '@mui/material'
import { LiveTerminal } from '../../shared/live-terminal'
import type { Run } from '../ApiProvider'
import { useRuns } from './RunData'
import { runFailed, runStatus } from './runStatus'
import type { StopForRun } from './useCommandActions'

export function RunHistoryPanel({ run, number, stopFor }: { run: Run; number: number; stopFor: StopForRun }) {
  const status = useRef<HTMLSpanElement>(null)
  const { sourceFor } = useRuns()
  const source = sourceFor(run.id)
  const { canStop, stop, stopError } = stopFor(run, source)
  return <Stack sx={{ height: '100%', p: 1.25, gap: 1, overflow: 'auto' }}>
    <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
      <Typography component="span" ref={status} tabIndex={-1} variant="subtitle2" role="status" color={runFailed(run) ? 'error.dark' : 'text.primary'}
        sx={{ fontWeight: 650, overflowWrap: 'anywhere' }}>Run {number} · {runStatus(run)}</Typography>
      <Button size="small" variant="outlined" color="error" disabled={!canStop} onClick={() => {
        // Keep keyboard focus in the dialog when Stop becomes disabled.
        status.current?.focus()
        stop()
      }}>Stop</Button>
    </Stack>
    {stopError && <Alert severity="error">{stopError.message}</Alert>}
    <Box sx={{ flex: 1, minHeight: 48 }}>
      <LiveTerminal fillHeight label={`Run ${number} output`} source={source} />
    </Box>
  </Stack>
}
