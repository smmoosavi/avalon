import { Stack, Typography } from '@mui/material'
import { TabLayout } from '../../shared/command-layout'
import { OpenButton } from '../../shared/open-button'
import { OpenControl, OpenWireLogic } from '../../shared/open-wire'
import type { DefinitionIdentity } from '../../shared/command-configuration'
import type { Run } from '../ApiProvider'
import { useRuns } from './RunData'
import { CommandStatus } from './CommandStatus'
import { CommandLabel } from './CommandLabel'
import { CommandController } from './CommandController'
import { useDashboardData } from './DashboardData'
import { ListDialog } from './ListDialog'

function commandKey({ directory, projectId, fileId, commandId }: DefinitionIdentity) {
  return JSON.stringify([directory, projectId, fileId, commandId])
}

export function CommandList() {
  const { model, stale } = useDashboardData()
  const { runs, loading, error } = useRuns()
  // The run list is in launch order, so the last entry for each command wins.
  const latest = new Map<string, Run>()
  for (const run of runs) {
    if (run.definition) latest.set(commandKey(run.definition), run)
  }
  const items = model?.commands.map(({ definition, command }) => {
    const id = commandKey(definition)
    const { projectId, fileId, commandId } = definition
    const identity = `${projectId}/${fileId}/${commandId}`
    return {
      id,
      definition, command, identity,
      label: <CommandLabel title={command.title} identity={identity}>
        {!loading && <CommandStatus run={latest.get(id)} unavailable={!!error} />}
      </CommandLabel>,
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
