import { Typography } from '@mui/material'
import type { Run } from '../ApiProvider'
import { runFailed } from './runStatus'
import { statusColor } from './statusColor'

function summary(run?: Run) {
  if (!run) return { text: 'Not run', tone: 'grey' } as const
  if (run.status === 'running') return { text: 'Running', tone: 'success' } as const
  if (run.status === 'stopping') return { text: 'Stopping', tone: 'warning' } as const
  if (runFailed(run)) return { text: 'Failed', tone: 'error' } as const
  return { text: 'Success', tone: 'primary' } as const
}

export function CommandStatus({ run, unavailable }: { run?: Run; unavailable: boolean }) {
  const { text, tone } = unavailable ? { text: 'Unknown', tone: 'grey' } as const : summary(run)
  return <Typography component="span" variant="caption" sx={{
    alignSelf: 'center', textAlign: 'center', width: '5.25rem', maxWidth: '100%',
    borderRadius: 1, py: 0.25, fontWeight: 600, lineHeight: 1.45,
    color: tone === 'grey' ? 'text.secondary' : statusColor(tone),
    bgcolor: theme => tone === 'grey' ? theme.palette.action.hover : theme.alpha(theme.palette[tone].main, 0.09),
    '@container (max-width: 280px)': { mt: 0.5 },
  }}>
    {text}
  </Typography>
}
