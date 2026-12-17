import { Alert, Button, Fade, Stack, Typography } from '@mui/material'
import { useDashboardData } from './DashboardData'
import { CommandList } from './CommandList'
import { RunList } from './RunList'
import { ProjectSection } from './ProjectSection'
import { useRuns } from './RunData'

export function DashboardContent() {
  const { model, error, reload, reloading, stale } = useDashboardData()
  const { error: runError, refresh } = useRuns()
  return <Stack component="main" spacing={3} sx={{ p: { xs: 2, sm: 3 } }}>
    <Stack direction="row" sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
      <Typography component="h1" variant="h5" sx={{ mr: 'auto' }}>Dashboard</Typography>
      <CommandList />
      <RunList />
      <Button variant="outlined" disabled={reloading} onClick={() => { reload(); refresh() }}>Reload</Button>
    </Stack>
    {stale && <Alert severity="warning">Configuration changed. Reload before running again.</Alert>}
    {runError && <Alert severity="error">Could not refresh runs: {runError.message}</Alert>}
    {error && <Alert severity="error" sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
      {error.message}
    </Alert>}
    {!model && !error && <Fade in style={{ transitionDelay: '250ms' }}>
      <Typography>Loading dashboard…</Typography>
    </Fade>}
    {model?.projects.length === 0 && <Typography role="status">No layouts configured.</Typography>}
    {model?.projects.map(project => <ProjectSection key={project.id} project={project} />)}
  </Stack>
}
