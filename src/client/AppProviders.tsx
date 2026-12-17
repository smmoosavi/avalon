import { useWire } from '@forminator/react-wire'
import { useState, type ReactNode } from 'react'
import { AccessControl, type AccessState } from './AccessControl'
import { ApiProvider } from './ApiProvider'
import { createApi, initialAccess } from './api'
import CssBaseline from '@mui/material/CssBaseline'
import { ThemeProvider } from '@mui/material/styles'
import { theme } from './theme'

export default function AppProviders({ children }: { children: ReactNode }) {
  const access$ = useWire<AccessState>(null, initialAccess)
  const [api] = useState(() => createApi(() => access$.setValue('rejected')))
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline enableColorScheme />
      <AccessControl access$={access$}>
        <ApiProvider api={api}>{children}</ApiProvider>
      </AccessControl>
    </ThemeProvider>
  )
}
