import { useRef } from 'react'
import { Alert, Box, Button, Stack, Typography } from '@mui/material'
import { LiveTerminal } from '../../shared/live-terminal'
import type { Run } from '../ApiProvider'
import { useRuns } from './RunData'
import { runFailed, runStatus } from './runStatus'
import { statusColor } from './statusColor'
import type { StopForRun } from './useCommandActions'

export function RunHistoryPanel({ run, number, stopFor, title }: { title?: string; run: Run; number: number; stopFor: StopForRun }) {
  const status = useRef<HTMLSpanElement>(null)
  const { sourceFor } = useRuns()
  const source = sourceFor(run.id)
  const { canStop, stop, stopError } = stopFor(run, source)
  return <Stack sx={{ height: '100%', p: 1.25, gap: 1, overflow: 'auto' }}>
    <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
      <Stack direction="row" sx={{ flex: 1, alignItems: 'center', flexWrap: 'wrap', columnGap: 1, minWidth: 0 }}>
        {title && <Box sx={{ mr: 'auto', overflowWrap: 'anywhere' }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 650 }}>{title}</Typography>
          {run.startedAt && <Typography component="time" dateTime={run.startedAt} variant="caption" sx={{ color: 'text.secondary' }}>
            {new Date(run.startedAt).toLocaleString()}
          </Typography>}
        </Box>}
        <Typography component="span" ref={status} tabIndex={-1} variant="subtitle2" role="status"
          sx={{ color: runFailed(run) ? statusColor('error') : 'text.primary', fontWeight: 650, overflowWrap: 'anywhere' }}>Run {number} · {runStatus(run)}</Typography>
      </Stack>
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
