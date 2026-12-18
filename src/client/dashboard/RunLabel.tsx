import { Box, Typography } from '@mui/material'
import type { Run } from '../ApiProvider'
import { CommandLabel } from './CommandLabel'
import { runFailed, runStatus } from './runStatus'
import { statusColor } from './statusColor'

export function RunLabel({ run, number, title, identity }: {
  run: Run
  number: number
  title: string
  identity?: string
}) {
  const started = run.startedAt && new Date(run.startedAt)
  return <CommandLabel title={title} identity={identity}>
    <Box component="span" sx={{
      textAlign: 'right', flexShrink: 0, maxWidth: '46%', fontVariantNumeric: 'tabular-nums',
      '@container (max-width: 280px)': {
        display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 1, width: '100%', maxWidth: '100%',
      },
    }}>
      <Typography component="span" variant="caption" sx={{
        display: 'block', fontWeight: 600,
        color: runFailed(run) ? statusColor('error') : run.status === 'running' ? statusColor('success') : 'text.secondary',
      }}>
        {run.status === 'failed' ? 'Failed' : runStatus(run)}
      </Typography>
      <Typography component="span" variant="caption" sx={{ color: 'text.secondary', fontWeight: 400 }}>
        #{number}
        {started && <time dateTime={run.startedAt} title={started.toLocaleString()}> · {started.toLocaleTimeString()}</time>}
      </Typography>
    </Box>
  </CommandLabel>
}
