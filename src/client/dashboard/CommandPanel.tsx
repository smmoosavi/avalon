import type { ReactNode } from 'react'
import { useSelector, useWireValue } from '@forminator/react-wire'
import { Alert, Box, Button, Stack, Typography } from '@mui/material'
import { LiveTerminalViewer, useLiveTerminalWire } from '../../shared/live-terminal'
import type { Run } from '../ApiProvider'
import { runFailed, runStatus } from './runStatus'
import { statusColor } from './statusColor'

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
  const failed = latest && runFailed(latest)
  const tone = failed ? 'error' : latest?.status === 'running' ? 'success' : 'primary'
  return <Stack role="group" aria-label={`Command ${identity}`} sx={{
    flex: 1, p: { xs: 0.75, sm: 1.25 }, gap: 1, minHeight: 0, overflow: 'auto', containerType: 'inline-size',
  }}>
    <Stack direction="row" sx={{
      alignItems: 'center', flexWrap: 'wrap', columnGap: 1, rowGap: 0.75,
      '@container (max-width: 470px)': { justifyContent: 'space-between' },
    }}>
      <Typography component="span" variant="subtitle2" sx={{
        flex: '1 1 8rem', fontWeight: 650, overflowWrap: 'anywhere',
        '@container (max-width: 470px)': { flexBasis: '100%' },
      }}>{title}</Typography>
      <Typography variant="caption" role="status" sx={{
        overflowWrap: 'anywhere', borderRadius: 1, px: 0.75, py: 0.25, fontWeight: 600, lineHeight: 1.45,
        color: latest ? statusColor(tone) : 'text.secondary',
        backgroundColor: theme => latest ? theme.alpha(theme.palette[tone].main, 0.09) : theme.palette.action.hover,
      }}>
        {completion && latest?.status === 'exited' ? <>
          <Box component="span" sx={{ position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clipPath: 'inset(50%)' }}>{completion}</Box>
          <span aria-hidden>{runStatus(latest)}</span>
        </> : completion ?? (latest ? runStatus(latest) : 'No runs')}
      </Typography>
      <Stack direction="row" sx={{
        gap: 0.75, alignItems: 'center', flexWrap: 'wrap', maxWidth: '100%',
        '& button': { minWidth: 0, minHeight: 32, px: 1.25 },
        '@container (max-width: 230px)': {
          width: '100%', gap: 0.5,
          '& button': { flexGrow: 1, px: 0.5 },
          '& > button': { width: '100%' },
        },
      }}>
        {history}
        <Stack direction="row" sx={{ gap: 0.5, flexGrow: 1, maxWidth: '100%', flexWrap: 'wrap' }}>
          <Button size="small" variant="contained" aria-haspopup={requiresInputs ? 'dialog' : undefined}
            disabled={!canRun} onClick={() => terminal$.fns.run()}>Run</Button>
          <Button size="small" color="error" disabled={!canStop || completion !== null}
            onClick={() => terminal$.fns.stop()}>Stop</Button>
        </Stack>
      </Stack>
    </Stack>
    {launchError && <Alert severity="error">{launchError.message}</Alert>}
    {stopError && <Alert severity="error">{stopError.message}</Alert>}
    {latest && <Box sx={{ flex: 1, minHeight: 48 }}>
      <LiveTerminalViewer fillHeight autoScroll label={`Output ${identity}`} />
    </Box>}
  </Stack>
}
