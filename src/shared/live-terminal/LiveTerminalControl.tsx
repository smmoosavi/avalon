import { useWire } from '@forminator/react-wire'
import type { ReactNode } from 'react'
import { LiveTerminalContext, type LiveTerminalSnapshot, type LiveTerminalWire } from './live-terminal-wire'

export interface LiveTerminalControlProps {
  children: ReactNode
  wire$?: LiveTerminalWire
}

/** Owns a stable wire, or shares the supplied wire. Does not collect output itself. */
export function LiveTerminalControl({ children, wire$ }: LiveTerminalControlProps) {
  // Use the supplied wire directly, allowing prop changes without uplink rewiring.
  const owned = useWire<LiveTerminalSnapshot>(null, { items: [], state: 'active' })
  return <LiveTerminalContext value={wire$ ?? owned}>{children}</LiveTerminalContext>
}
