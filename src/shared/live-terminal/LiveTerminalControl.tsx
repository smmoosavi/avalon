import { useWire } from '@forminator/react-wire'
import type { ReactNode } from 'react'
import {
  emptySnapshot, LiveTerminalContext,
  type LiveTerminalSnapshot, type LiveTerminalWire, type TerminalViewFns,
} from './live-terminal-wire'

export interface LiveTerminalControlProps {
  children: ReactNode
  wire$?: LiveTerminalWire
}

/** Provides a stable wire. Logic and collection are supplied by separate components. */
export function LiveTerminalControl({ wire$, children }: LiveTerminalControlProps) {
  const owned = useWire<LiveTerminalSnapshot, TerminalViewFns>(null, emptySnapshot)
  // Resolve directly so changing an explicit wire does not rewire a hook uplink.
  return <LiveTerminalContext value={wire$ ?? owned}>{children}</LiveTerminalContext>
}
