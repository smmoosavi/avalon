import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import AppProviders from './AppProviders'
import { api, token } from './api'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppProviders>
      <App hasToken={Boolean(token)} definitions={{
        list: signal => api.definitions.list.query(undefined, { signal }),
        reload: () => api.definitions.reload.mutate(),
      }} />
    </AppProviders>
  </StrictMode>,
)
