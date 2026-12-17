import type { ReactNode } from 'react'
import { useSelector, useWireValue } from '@forminator/react-wire'
import { Alert, Box, Button, Stack, Typography } from '@mui/material'
import { LiveTerminalViewer, useLiveTerminalWire } from '../../shared/live-terminal'
import type { Run } from '../ApiProvider'
import { runStatus } from './runStatus'

export function CommandPanel({ identity, title, requiresInputs, latest, history, canRun, canStop,
  launchError, stopError }: {
  identity: string
  title: string
  requiresInputs: boolean
  latest?: Run
  history: ReactNode
  canRun: boolean
  canStop: boolean
  launchError: Error | null
  stopError: Error | null
}) {
  const terminal$ = useLiveTerminalWire()
  const completion$ = useSelector({
    get: ({ get }) => {
      const output = get(terminal$)
      return output.state === 'completed' ? output.message ?? 'Output complete.' : null
    },
  }, [terminal$])
  const completion = useWireValue(completion$)
  return <Stack role="group" aria-label={`Command ${identity}`} sx={{ flex: 1, p: 1, gap: 0.5, minHeight: 0, overflow: 'auto' }}>
    <Stack direction="row" sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 0.5 }}>
      <Typography component="span" variant="subtitle2" sx={{ flex: '1 1 auto', overflowWrap: 'anywhere' }}>{title}</Typography>
      <Typography variant="caption" role="status" sx={{ overflowWrap: 'anywhere' }}>
        {latest ? completion ?? runStatus(latest) : 'No runs'}
      </Typography>
      {history}
      <Button size="small" variant="contained" disabled={!canRun} onClick={() => terminal$.fns.run()}>Run</Button>
      <Button size="small" disabled={!canStop || completion !== null} onClick={() => terminal$.fns.stop()}>Stop</Button>
    </Stack>
    {requiresInputs && <Typography variant="caption">Requires inputs</Typography>}
    {launchError && <Alert severity="error">{launchError.message}</Alert>}
    {stopError && <Alert severity="error">{stopError.message}</Alert>}
    {latest && <Box sx={{ flex: 1, minHeight: 48 }}>
      <LiveTerminalViewer fillHeight label={`Output ${identity}`} />
    </Box>}
  </Stack>
}
