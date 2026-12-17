import { createContext, use, type ReactNode } from 'react'
import { useWire, type Wire } from '@forminator/react-wire'
import { InvalidTokenError } from './response'

export type AccessState = 'missing' | 'present' | 'rejected'
const AccessContext = createContext<Wire<AccessState> | null>(null)

export function AccessControl({ initial = 'missing', access$, children }: {
  initial?: AccessState
  access$?: Wire<AccessState>
  children: ReactNode
}) {
  const wire = useWire(access$, initial)
  return <AccessContext value={wire}>{children}</AccessContext>
}

export function useAccessWire() {
  const wire = use(AccessContext)
  if (!wire) throw new Error('AccessControl is required')
  return wire
}

export function useAccessErrorHandler() {
  const access$ = useAccessWire()
  return (error: unknown) => {
    // tRPC wraps errors thrown by the HTTP link.
    if (error instanceof InvalidTokenError || (error instanceof Error && error.cause instanceof InvalidTokenError)) {
      access$.setValue('rejected')
    }
  }
}
