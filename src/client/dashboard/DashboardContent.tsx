import { Alert, Box, Button, Fade, Stack, Typography } from '@mui/material'
import { useDashboardData } from './DashboardData'
import { CommandList } from './CommandList'
import { RunList } from './RunList'
import { ThemeButton } from './ThemeButton'
import { ProjectSection } from './ProjectSection'
import { useRuns } from './RunData'

export function DashboardContent() {
  const { model, error, reload, reloading, stale } = useDashboardData()
  const { error: runError, refresh } = useRuns()
  return <Stack component="main" spacing={2} sx={{ px: { xs: 1.25, sm: 3 }, pb: 3 }}>
    <Stack component="header" direction="row" sx={{
      alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1,
      py: 1.5, borderBottom: 1, borderColor: 'divider',
    }}>
      <Stack direction="row" sx={{ alignItems: 'center', gap: 1.25 }}>
        <Box component="span" aria-hidden sx={{
          bgcolor: '#193354', color: '#96e8de', borderRadius: 1.25, px: 0.75, font: 'bold 18px/32px monospace',
          '&::before': { content: '">_"' },
        }} />
        <Stack direction="row" sx={{ alignItems: 'baseline', gap: 1 }}>
          <Typography component="h1" variant="h5" sx={{ fontWeight: 750, letterSpacing: '-0.03em' }}>
            Avalon
          </Typography>
          <Typography variant="caption" color="text.secondary">{import.meta.env.AVALON_VERSION}</Typography>
        </Stack>
      </Stack>
      <ThemeButton />
      <Stack direction="row" sx={{
        gap: 1, width: { xs: '100%', sm: 'auto' },
        '& button': { px: 1.5, bgcolor: 'background.paper', flexGrow: { xs: 1, sm: 0 }, borderColor: 'divider' },
        '& button:hover': { bgcolor: 'action.hover', borderColor: 'primary.main' },
      }}>
        <CommandList />
        <RunList />
        <Button variant="outlined" disabled={reloading} onClick={() => { reload(); refresh() }}>Reload</Button>
      </Stack>
    </Stack>
    {stale && <Alert severity="warning">Configuration changed. Reload before running again.</Alert>}
    {runError && <Alert severity="error">Could not refresh runs: {runError.message}</Alert>}
    {error && <Alert severity="error" sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
      {error.message}
      {!model && <Typography variant="body2" sx={{ mt: 0.5 }}>Check the configuration, then choose Reload.</Typography>}
    </Alert>}
    {!model && !error && <Fade in style={{ transitionDelay: '250ms' }}>
      <Typography>Loading dashboard…</Typography>
    </Fade>}
    {model?.projects.length === 0 && <Stack role="status" spacing={1} sx={{
      textAlign: 'center', py: 6, px: 2, bgcolor: 'background.paper', borderRadius: 2, border: 1, borderColor: 'divider',
    }}>
      <Typography sx={{ fontWeight: 700 }}>No layouts configured.</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ textWrap: 'balance' }}>
        {model.commands.length > 0 && 'Open Commands to run a command. '}
        Add a layout to a command file, then choose Reload.
      </Typography>
    </Stack>}
    {model?.projects.map(project => <ProjectSection key={project.id} project={project} />)}
  </Stack>
}
