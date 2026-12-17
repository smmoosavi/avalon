import { Alert, Box } from '@mui/material'
import { use } from 'react'
import { ViewerContext } from '../../shared/command-layout'
import { JsonViewer } from '../../shared/json-viewer'
import type { DashboardLayout } from './model'

type Target = DashboardLayout['viewers'][number]

export function CommandPreview({ targets }: { targets: ReadonlyMap<string, Target> }) {
  const viewer = use(ViewerContext)
  const target = viewer?.id && targets.get(viewer.id)
  if (!target) throw new Error('Expected a dashboard viewer')

  const { directory, projectId, fileId, commandId } = target.definition
  const identity = `${projectId}/${fileId}/${commandId}`
  return <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column', overflow: 'auto' }}>
    {target.command
      ? <JsonViewer aria-label={`Command ${identity}`} value={target.command} />
      : <Alert severity="error" sx={{ overflowWrap: 'anywhere' }}>
          Command not found: {identity} (configuration directory: {directory})
        </Alert>}
  </Box>
}
