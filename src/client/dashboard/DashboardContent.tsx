import { Alert, Button, Fade, Stack, Typography } from '@mui/material'
import { useDashboardData } from './DashboardData'
import { ProjectSection } from './ProjectSection'

export function DashboardContent() {
  const { model, error, reload, reloading } = useDashboardData()
  return <Stack component="main" spacing={3} sx={{ p: { xs: 2, sm: 3 } }}>
    <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
      <Typography component="h1" variant="h5">Dashboard</Typography>
      <Button variant="outlined" disabled={reloading} onClick={() => reload()}>Reload</Button>
    </Stack>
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
