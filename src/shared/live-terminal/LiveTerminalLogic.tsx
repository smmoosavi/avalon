import { useFn } from '@forminator/react-wire'
import { useCallback } from 'react'
import type { Defer } from '../defer'
import { useLiveTerminalWire, type LiveTerminalWire, type TerminalViewFns } from './live-terminal-wire'

export interface LiveTerminalLogicProps {
  wire$?: LiveTerminalWire
  fns: TerminalViewFns
}

/** Replaceable action bindings. Mount one execution handler per method, plus any observers. */
export function LiveTerminalLogic({ wire$, fns }: LiveTerminalLogicProps) {
  const wire = useLiveTerminalWire(wire$)
  useFn(wire, 'run', useCallback((completion?: Defer<void>) => fns.run(completion), [fns]))
  useFn(wire, 'stop', useCallback((completion?: Defer<void>) => fns.stop(completion), [fns]))
  useFn(wire, 'write', useCallback((data: string, completion?: Defer<void>) => fns.write(data, completion), [fns]))
  return null
}
