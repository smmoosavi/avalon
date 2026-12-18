import { useWire } from '@forminator/react-wire'
import { useState, type ReactNode } from 'react'
import { AccessControl, type AccessState } from './AccessControl'
import { ApiProvider } from './ApiProvider'
import { createApi, initialAccess } from './api'
import { AppThemeProvider } from './AppThemeProvider'

export default function AppProviders({ children }: { children: ReactNode }) {
  const access$ = useWire<AccessState>(null, initialAccess)
  const [api] = useState(() => createApi(() => access$.setValue('rejected')))
  return (
    <AppThemeProvider>
      <AccessControl access$={access$}>
        <ApiProvider api={api}>{children}</ApiProvider>
      </AccessControl>
    </AppThemeProvider>
  )
}
