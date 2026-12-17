import { Alert, Button, Stack, Typography } from '@mui/material'
import { JsonViewer } from '../shared/json-viewer'
import { AccessTokenGuard } from './AccessTokenGuard'
import { DashboardDataProvider, useDashboardData } from './dashboard/DashboardData'

function DashboardContent() {
  const { model, error, reload, reloading } = useDashboardData()
  return <Stack component="main" spacing={2} sx={{ p: 2 }}>
    <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
      <Typography component="h1" variant="h5">Dashboard data</Typography>
      <Button variant="outlined" disabled={reloading} onClick={() => reload()}>Reload</Button>
    </Stack>
    {error && <Alert severity="error" sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
      {error.message}
    </Alert>}
    {model && <JsonViewer value={model} />}
  </Stack>
}

function Dashboard() {
  return <DashboardDataProvider>
    <DashboardContent />
  </DashboardDataProvider>
}

export default function App() {
  return <AccessTokenGuard>
    <Dashboard />
  </AccessTokenGuard>
}
