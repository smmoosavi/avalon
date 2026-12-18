import { Alert, Box } from '@mui/material'
import { use } from 'react'
import { ViewerContext } from '../../shared/command-layout'
import { CommandController } from './CommandController'
import type { DashboardLayout } from './model'

type Target = DashboardLayout['viewers'][number]

export function CommandViewer({ targets }: { targets: ReadonlyMap<string, Target> }) {
  const viewer = use(ViewerContext)
  const target = viewer?.id && targets.get(viewer.id)
  if (!target) throw new Error('Expected a dashboard viewer')

  const { directory, projectId, fileId, commandId } = target.definition
  const identity = `${projectId}/${fileId}/${commandId}`
  return <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column', overflow: 'auto' }}>
    {target.command
      ? <CommandController key={JSON.stringify([viewer.id, directory, projectId, fileId, commandId])}
          identity={identity} definition={target.definition} command={target.command} />
      : <Alert severity="error" sx={{ m: 1 }}>
          Command not found: {identity} (configuration directory: {directory}). Check the reference, then choose Reload.
        </Alert>}
  </Box>
}
