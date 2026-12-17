import { Box } from '@mui/material'
import { LayoutProvider, LayoutRenderer } from '../../shared/command-layout'
import { CommandPreview } from './CommandPreview'
import type { DashboardLayout } from './model'

export function LayoutPreview({ item }: { item: DashboardLayout }) {
  const targets = new Map(item.viewers.map(viewer => [viewer.id, viewer]))
  return <Box sx={{ height: 'clamp(10rem, 30vh, 24rem)' }}>
    <LayoutProvider viewers={{ command: <CommandPreview targets={targets} /> }}>
      <LayoutRenderer layout={item.layout} />
    </LayoutProvider>
  </Box>
}
