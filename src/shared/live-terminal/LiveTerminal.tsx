import { useWire } from '@forminator/react-wire'
import { LiveTerminalCollector } from './LiveTerminalCollector'
import { LiveTerminalViewer } from './LiveTerminalViewer'
import { LiveTerminalControl } from './LiveTerminalControl'
import type { TerminalOutputSource } from './TerminalOutputSource'

export interface LiveTerminalProps {
  source: TerminalOutputSource
  label?: string
}

/** Convenience composition. Mount collector/control separately to collect while hidden. */
export function LiveTerminal({ source, label }: LiveTerminalProps) {
  // Seed retained output for the first render (also useful during SSR).
  const wire$ = useWire(null, () => source.getSnapshot())
  return <LiveTerminalControl wire$={wire$}>
    <LiveTerminalCollector source={source} />
    <LiveTerminalViewer label={label} />
  </LiveTerminalControl>
}
