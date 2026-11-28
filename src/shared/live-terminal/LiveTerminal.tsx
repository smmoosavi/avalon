import { Box } from '@mui/material'
import { memo, useCallback, useSyncExternalStore } from 'react'
import { TerminalView } from '../terminal-view'
import { renderTextRuns } from '../terminal-view/ansi-render'
import type { TerminalOutputItem, TerminalOutputSource } from './TerminalOutputSource'

export interface LiveTerminalProps {
  source: TerminalOutputSource
  label?: string
}

const OutputLine = memo(function OutputLine({ item }: { item: TerminalOutputItem }) {
  return <span>{renderTextRuns(item.runs)}</span>
})

/** Read-only retained output. The source owns attachment and history. */
export function LiveTerminal({ source, label = 'Terminal output' }: LiveTerminalProps) {
  const subscribe = useCallback((listener: () => void) => source.subscribe(listener), [source])
  const getSnapshot = useCallback(() => source.getSnapshot(), [source])
  const snapshot = useSyncExternalStore(subscribe, getSnapshot)
  const status = snapshot.state === 'active' ? '' :
    snapshot.message ?? (snapshot.state === 'completed' ? 'Output complete.' : 'Output unavailable.')
  return <Box>
    <TerminalView role="region" aria-label={label}>{snapshot.items.map(item => <OutputLine key={item.id} item={item} />)}</TerminalView>
    <Box role="status" aria-live="polite" sx={snapshot.state === 'failed' ?
      { color: 'error.main', typography: 'caption' } :
      { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clipPath: 'inset(50%)', whiteSpace: 'nowrap' }}>
      {status}
    </Box>
  </Box>
}
