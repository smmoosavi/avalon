import { Box, Typography } from '@mui/material'
import { TabLayout } from '../../shared/command-layout'
import type { Run } from '../ApiProvider'
import { RunHistoryPanel } from './RunHistoryPanel'
import { RunningIndicator } from './RunningIndicator'
import { runStatus } from './runStatus'
import type { StopForRun } from './useCommandActions'

export function RunHistoryTabs({ runs, stopFor }: { runs: Run[]; stopFor: StopForRun }) {
  const items = runs.map((run, index) => ({
    id: run.id, run,
    number: index + 1,
    label: <Box component="span" sx={{ textAlign: 'left', width: '100%', textTransform: 'none' }}>
      <RunningIndicator running={run.status === 'running'} />
      Run {index + 1} · {runStatus(run)}
      {run.startedAt && <Typography component="time" dateTime={run.startedAt} variant="caption" sx={{ display: 'block' }}>
        {new Date(run.startedAt).toLocaleString()}
      </Typography>}
    </Box>,
  })).reverse()
  return <TabLayout orientation="vertical" label="Run history" items={items}
    renderPanel={({ run, number }, active) => active &&
      <RunHistoryPanel run={run} number={number} stopFor={stopFor} />} />
}
