import { useWireValue } from '@forminator/react-wire'
import { Alert, Box, Button, NativeSelect, Stack, Typography } from '@mui/material'
import { LiveTerminalViewer, useLiveTerminalWire } from '../../shared/live-terminal'
import type { Run } from '../ApiProvider'

function status(run?: Run) {
  if (run?.status === 'failed') return run.error ?? 'Failed'
  if (run?.status === 'exited') return run.signal !== null ? `Signal ${run.signal}` : `Exit code ${run.exitCode}`
  return run?.status === 'stopping' ? 'Stopping' : 'Running'
}

export function CommandPanel({ identity, title, requiresInputs, runs, selected, id, select, canRun, canStop,
  launchError, stopError }: {
  identity: string
  title: string
  requiresInputs: boolean
  runs: Run[]
  selected?: Run
  id?: string
  select(id: string): void
  canRun: boolean
  canStop: boolean
  launchError: Error | null
  stopError: Error | null
}) {
  const terminal$ = useLiveTerminalWire()
  const output = useWireValue(terminal$)
  const completed = !!id && output.state === 'completed'
  return <Stack role="group" aria-label={`Command ${identity}`} sx={{ p: 1, gap: 0.5, minHeight: 0, overflow: 'auto' }}>
    <Stack direction="row" sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 0.5 }}>
      <Typography component="span" variant="subtitle2" sx={{ flex: '1 1 auto', overflowWrap: 'anywhere' }}>{title}</Typography>
      <Typography variant="caption" role="status" sx={{ overflowWrap: 'anywhere' }}>
        {completed ? output.message : id ? status(selected) : 'Detached'}
      </Typography>
      <Button size="small" variant="contained" disabled={!canRun} onClick={() => terminal$.fns.run()}>Run</Button>
      <Button size="small" disabled={!canStop || completed} onClick={() => terminal$.fns.stop()}>Stop</Button>
    </Stack>
    {requiresInputs && <Typography variant="caption">Requires inputs</Typography>}
    <Stack direction="row" sx={{ gap: 1 }}>
      <NativeSelect inputProps={{ 'aria-label': 'Run selection' }} value={id ?? ''}
        onChange={event => select(event.target.value)} sx={{ flex: 1, minWidth: 0, typography: 'body2' }}>
        <option value="">Select a run</option>
        {id && !selected && <option value={id}>{id}</option>}
        {runs.map(run => <option key={run.id} value={run.id}>{run.id.slice(0, 8)} · {status(run)}</option>)}
      </NativeSelect>
      <Button size="small" disabled={!id} onClick={() => select('')}>Detach</Button>
    </Stack>
    {launchError && <Alert severity="error">{launchError.message}</Alert>}
    {stopError && <Alert severity="error">{stopError.message}</Alert>}
    {id && <Box sx={{ overflow: 'auto', minHeight: 48 }}>
      <LiveTerminalViewer label={`Output ${identity}`} />
    </Box>}
  </Stack>
}
