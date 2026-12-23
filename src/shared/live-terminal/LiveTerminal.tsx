import { useWire } from '@forminator/react-wire'
import { LiveTerminalCollector } from './LiveTerminalCollector'
import { LiveTerminalViewer } from './LiveTerminalViewer'
import { LiveTerminalControl } from './LiveTerminalControl'
import type { LiveTerminalSnapshot, TerminalViewFns } from './live-terminal-wire'
import type { TerminalOutputSource } from './TerminalOutputSource'

export interface LiveTerminalProps {
  source: TerminalOutputSource
  label?: string
  fillHeight?: boolean
  autoScroll?: boolean
}

/** Convenience composition. Mount collector/control separately to collect while hidden. */
export function LiveTerminal({ source, label, fillHeight, autoScroll }: LiveTerminalProps) {
  // Seed retained output for the first render (also useful during SSR).
  const wire$ = useWire<LiveTerminalSnapshot, TerminalViewFns>(null, () => source.getSnapshot())
  return <LiveTerminalControl wire$={wire$}>
    <LiveTerminalCollector source={source} />
    <LiveTerminalViewer label={label} fillHeight={fillHeight} autoScroll={autoScroll} />
  </LiveTerminalControl>
}
