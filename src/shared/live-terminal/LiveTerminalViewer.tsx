import { Box } from '@mui/material'
import { memo } from 'react'
import { useWireValue } from '@forminator/react-wire'
import { TerminalView } from '../terminal-view'
import { renderTextRuns } from '../terminal-view/ansi-render'
import type { TerminalOutputItem } from './TerminalOutputSource'
import { useLiveTerminalWire, type ReadonlyLiveTerminalOutputWire } from './live-terminal-wire'

export interface LiveTerminalViewerProps {
  wire$?: ReadonlyLiveTerminalOutputWire
  label?: string
  fillHeight?: boolean
  autoScroll?: boolean
}

const OutputLine = memo(function OutputLine({ item }: { item: TerminalOutputItem }) {
  return <span>{renderTextRuns(item.runs)}</span>
})

/** Passive display of a snapshot wire; never attaches to an output source. */
export function LiveTerminalViewer({ wire$, label = 'Terminal output', fillHeight, autoScroll }: LiveTerminalViewerProps) {
  const snapshot = useWireValue(useLiveTerminalWire(wire$))
  const status = snapshot.state === 'active' ? '' :
    snapshot.message ?? (snapshot.state === 'completed' ? 'Output complete.' : 'Output unavailable.')
  return <Box sx={fillHeight ? { height: '100%', display: 'grid', gridTemplateRows: 'minmax(0, 1fr) auto' } : undefined}>
    <TerminalView role="region" aria-label={label} fillHeight={fillHeight} autoScroll={autoScroll}>
      {snapshot.items.map(item => <OutputLine key={item.id} item={item} />)}
    </TerminalView>
    <Box role="status" aria-live="polite" sx={snapshot.state === 'failed' ?
      { color: 'error.main', typography: 'caption' } :
      { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clipPath: 'inset(50%)', whiteSpace: 'nowrap' }}>
      {status}
    </Box>
  </Box>
}
