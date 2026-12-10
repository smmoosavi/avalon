import { createWire, type ReadonlyWire, type Wire } from '@forminator/react-wire'
import { createContext, useContext } from 'react'
import type { TerminalOutputSnapshot } from './TerminalOutputSource'

/** Final, immutable display rows and output status; independent of any transport. */
export type LiveTerminalSnapshot = TerminalOutputSnapshot
export type LiveTerminalWire = Wire<LiveTerminalSnapshot>
export type ReadonlyLiveTerminalWire = ReadonlyWire<LiveTerminalSnapshot>

const emptySnapshot: LiveTerminalSnapshot = { items: [], state: 'active' }

export function createLiveTerminalWire(snapshot: LiveTerminalSnapshot = emptySnapshot): LiveTerminalWire {
  return createWire(snapshot)
}

export const LiveTerminalContext = createContext<LiveTerminalWire | undefined>(undefined)

/** Resolve an explicit wire before context. Does not create a private fallback wire. */
export function useLiveTerminalWire(wire?: LiveTerminalWire): LiveTerminalWire
export function useLiveTerminalWire(wire: ReadonlyLiveTerminalWire | undefined): ReadonlyLiveTerminalWire
export function useLiveTerminalWire(wire?: ReadonlyLiveTerminalWire): ReadonlyLiveTerminalWire {
  const context = useContext(LiveTerminalContext)
  const resolved = wire ?? context
  if (!resolved) throw new Error('Live terminal requires a wire or a LiveTerminalControl ancestor.')
  return resolved
}
