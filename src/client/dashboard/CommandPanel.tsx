import { useWireValue } from '@forminator/react-wire'
import { Alert, Box, Button, Stack, Typography } from '@mui/material'
import { LiveTerminalViewer, useLiveTerminalWire } from '../../shared/live-terminal'
import type { Run } from '../ApiProvider'

function status(run: Run) {
  if (run.status === 'failed') return run.error ?? 'Failed'
  if (run.status === 'exited') return run.signal !== null ? `Signal ${run.signal}` : `Exit code ${run.exitCode}`
  return run.status === 'stopping' ? 'Stopping' : 'Running'
}

export function CommandPanel({ identity, title, requiresInputs, latest, canRun, canStop,
  launchError, stopError }: {
  identity: string
  title: string
  requiresInputs: boolean
  latest?: Run
  canRun: boolean
  canStop: boolean
  launchError: Error | null
  stopError: Error | null
}) {
  const terminal$ = useLiveTerminalWire()
  const output = useWireValue(terminal$)
  const completed = !!latest && output.state === 'completed'
  return <Stack role="group" aria-label={`Command ${identity}`} sx={{ flex: 1, p: 1, gap: 0.5, minHeight: 0, overflow: 'auto' }}>
    <Stack direction="row" sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 0.5 }}>
      <Typography component="span" variant="subtitle2" sx={{ flex: '1 1 auto', overflowWrap: 'anywhere' }}>{title}</Typography>
      <Typography variant="caption" role="status" sx={{ overflowWrap: 'anywhere' }}>
        {completed ? output.message : latest ? status(latest) : 'No runs'}
      </Typography>
      <Button size="small" variant="contained" disabled={!canRun} onClick={() => terminal$.fns.run()}>Run</Button>
      <Button size="small" disabled={!canStop || completed} onClick={() => terminal$.fns.stop()}>Stop</Button>
    </Stack>
    {requiresInputs && <Typography variant="caption">Requires inputs</Typography>}
    {launchError && <Alert severity="error">{launchError.message}</Alert>}
    {stopError && <Alert severity="error">{stopError.message}</Alert>}
    {latest && <Box sx={{ flex: 1, minHeight: 48 }}>
      <LiveTerminalViewer fillHeight label={`Output ${identity}`} />
    </Box>}
  </Stack>
}
