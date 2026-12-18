import { Box, Stack, Typography } from '@mui/material'
import { TabLayout } from '../../shared/command-layout'
import { OpenButton } from '../../shared/open-button'
import { OpenControl, OpenWireLogic } from '../../shared/open-wire'
import { CommandController } from './CommandController'
import { useDashboardData } from './DashboardData'
import { ListDialog } from './ListDialog'

export function CommandList() {
  const { model, stale } = useDashboardData()
  const items = model?.commands.map(({ definition, command }) => {
    const { directory, projectId, fileId, commandId } = definition
    const identity = `${projectId}/${fileId}/${commandId}`
    return {
      id: JSON.stringify([directory, projectId, fileId, commandId]),
      definition, command, identity,
      label: <Box component="span" sx={{ textAlign: 'left', width: '100%', fontWeight: 600, textTransform: 'none' }}>
        {command.title}
        <Typography component="span" variant="caption" sx={{ display: 'block', color: 'text.secondary', fontWeight: 400 }}>{identity}</Typography>
      </Box>,
    }
  }) ?? []
  return <OpenControl>
    <OpenWireLogic />
    <OpenButton aria-haspopup="dialog" disabled={!model}>Commands</OpenButton>
    <ListDialog title="All commands" empty={items.length ? null : 'No commands configured.'}>
      <TabLayout stackOnMobile orientation="vertical" label="Commands" items={items}
        renderPanel={({ identity, definition, command }, active) => active &&
          <Stack sx={{ height: '100%' }}>
            {stale && <Typography role="alert" sx={{ p: 1 }}>Close and reload before running again.</Typography>}
            <CommandController identity={identity} definition={definition} command={command} />
          </Stack>} />
    </ListDialog>
  </OpenControl>
}
