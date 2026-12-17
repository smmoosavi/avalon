import { Box } from '@mui/material'
import { LayoutProvider, LayoutRenderer } from '../../shared/command-layout'
import { CommandViewer } from './CommandViewer'
import type { DashboardLayout } from './model'

function layoutHeight(height: DashboardLayout['layout']['height'] = 0.75) {
  if (typeof height === 'number') return `calc(100vh * ${height})`
  // A root layout is the only track, so it gets the entire fractional share.
  if (height.endsWith('fr')) return '100vh'
  return height.replace('%', 'vh')
}

export function LayoutPreview({ item }: { item: DashboardLayout }) {
  const targets = new Map(item.viewers.map(viewer => [viewer.id, viewer]))
  return <Box sx={{ height: layoutHeight(item.layout.height) }}>
    <LayoutProvider viewers={{ command: <CommandViewer targets={targets} /> }}>
      <LayoutRenderer layout={item.layout} />
    </LayoutProvider>
  </Box>
}
