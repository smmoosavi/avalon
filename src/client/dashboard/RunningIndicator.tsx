import { Box } from '@mui/material'

export function RunningIndicator({ running }: { running: boolean }) {
  // Reserve the space even when idle. Ending a short run cancels the delayed fade.
  return <Box component="span" aria-hidden title={running ? 'Running' : undefined} sx={{
    display: 'inline-block', flexShrink: 0, width: 8, height: 8, mr: 0.75,
    borderRadius: '50%', bgcolor: 'success.main', opacity: 0,
    animation: running ? 'showRunningIndicator 120ms ease-out 300ms forwards' : 'none',
    '@keyframes showRunningIndicator': { to: { opacity: 1 } },
  }} />
}
