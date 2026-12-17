import type { ReactNode } from 'react'
import { AccessControl } from './AccessControl'
import { ApiProvider } from './ApiProvider'
import { api, initialAccess } from './api'
import CssBaseline from '@mui/material/CssBaseline'
import { ThemeProvider } from '@mui/material/styles'
import { theme } from './theme'

export default function AppProviders({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline enableColorScheme />
      <AccessControl initial={initialAccess}>
        <ApiProvider api={api}>{children}</ApiProvider>
      </AccessControl>
    </ThemeProvider>
  )
}
