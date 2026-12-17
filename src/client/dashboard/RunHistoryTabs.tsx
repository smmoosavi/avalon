import { Box, Typography } from '@mui/material'
import { TabLayout } from '../../shared/command-layout'
import { LiveTerminal } from '../../shared/live-terminal'
import type { Run } from '../ApiProvider'
import { useRuns } from './RunData'
import { runStatus } from './runStatus'

export function RunHistoryTabs({ runs }: { runs: Run[] }) {
  const { sourceFor } = useRuns()
  const items = runs.map((run, index) => ({
    id: run.id,
    number: index + 1,
    label: <Box component="span" sx={{ textAlign: 'left', width: '100%', textTransform: 'none' }}>
      Run {index + 1} · {runStatus(run)}
      {run.startedAt && <Typography component="time" dateTime={run.startedAt} variant="caption" sx={{ display: 'block' }}>
        {new Date(run.startedAt).toLocaleString()}
      </Typography>}
    </Box>,
  })).reverse()
  return <TabLayout orientation="vertical" label="Run history" items={items}
    renderPanel={({ id, number }, active) => active && <Box sx={{ height: '100%', p: 1 }}>
      <LiveTerminal fillHeight label={`Run ${number} output`} source={sourceFor(id)} />
    </Box>} />
}
