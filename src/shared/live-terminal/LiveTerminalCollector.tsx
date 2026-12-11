import { useLayoutEffect } from 'react'
import type { TerminalOutputSource } from './TerminalOutputSource'
import { useLiveTerminalWire, type LiveTerminalOutputWire } from './live-terminal-wire'

export interface LiveTerminalCollectorProps {
  source: TerminalOutputSource
  wire$?: LiveTerminalOutputWire
}

/** Publishes final source snapshots without parsing or copying retained rows. */
export function LiveTerminalCollector({ source, wire$ }: LiveTerminalCollectorProps) {
  const wire = useLiveTerminalWire(wire$)
  useLayoutEffect(() => {
    let attached = true
    const publish = () => {
      if (attached) wire.setValue(source.getSnapshot())
    }
    // Subscribe first: attachment can synchronously replay output or complete.
    const detach = source.subscribe(publish)
    publish()
    return () => {
      // Invalidate before detaching, including callbacks invoked by detach itself.
      attached = false
      detach()
      // Retain the last snapshot; this wire may have other active owners.
    }
  }, [source, wire])
  return null
}
