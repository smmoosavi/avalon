import { type ReadonlyWire, type Wire } from '@forminator/react-wire'
import { createContext, useContext } from 'react'
import type { Defer } from '../defer'
import type { TerminalOutputSnapshot } from './TerminalOutputSource'

export interface TerminalViewFns {
  run: (completion?: Defer<void>) => void
  stop: (completion?: Defer<void>) => void
  write: (data: string, completion?: Defer<void>) => void
}

/** Rendered data stays independent of controller functions. */
export type LiveTerminalSnapshot = TerminalOutputSnapshot
export type LiveTerminalWire = Wire<LiveTerminalSnapshot, TerminalViewFns>
export type ReadonlyLiveTerminalWire = ReadonlyWire<LiveTerminalSnapshot, TerminalViewFns>
/** Narrow types for output consumers; the same action wire can be passed here. */
export type LiveTerminalOutputWire = Wire<LiveTerminalSnapshot>
export type ReadonlyLiveTerminalOutputWire = ReadonlyWire<LiveTerminalSnapshot>

export const emptySnapshot: LiveTerminalSnapshot = { items: [], state: 'active' }
export const LiveTerminalContext = createContext<LiveTerminalWire | undefined>(undefined)

/** Resolve an explicit wire before context without creating or binding a wire. */
export function useLiveTerminalWire(wire?: LiveTerminalWire): LiveTerminalWire
export function useLiveTerminalWire(wire: ReadonlyLiveTerminalWire | undefined): ReadonlyLiveTerminalWire
export function useLiveTerminalWire(wire: LiveTerminalOutputWire | undefined): LiveTerminalOutputWire
export function useLiveTerminalWire(wire: ReadonlyLiveTerminalOutputWire | undefined): ReadonlyLiveTerminalOutputWire
export function useLiveTerminalWire(wire?: ReadonlyLiveTerminalOutputWire): ReadonlyLiveTerminalOutputWire {
  const context = useContext(LiveTerminalContext)
  const resolved = wire ?? context
  if (!resolved) throw new Error('Live terminal requires a wire or a LiveTerminalControl ancestor.')
  return resolved
}
