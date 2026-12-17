import { useState } from 'react'
import { Alert, Button, Stack, Typography } from '@mui/material'
import { JsonViewer } from '../shared/json-viewer'
import { AccessTokenGuard } from './AccessTokenGuard'
import { DashboardDataProvider, useDashboardData, type Definitions } from './dashboard/DashboardData'
import { InvalidTokenError } from './response'

function Dashboard() {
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

export default function App({ hasToken, definitions }: { hasToken: boolean; definitions: Definitions }) {
  const [rejected, setRejected] = useState(false)
  function handleError(error: unknown): never {
    // tRPC wraps errors thrown by the HTTP link.
    if (error instanceof InvalidTokenError || (error instanceof Error && error.cause instanceof InvalidTokenError)) {
      setRejected(true)
    }
    throw error
  }

  return <AccessTokenGuard hasToken={hasToken} rejected={rejected}>
    <DashboardDataProvider definitions={{
      list: signal => definitions.list(signal).catch(handleError),
      reload: () => definitions.reload().catch(handleError),
    }}>
      <Dashboard />
    </DashboardDataProvider>
  </AccessTokenGuard>
}
