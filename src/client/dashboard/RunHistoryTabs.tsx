import { Box, Typography } from '@mui/material'
import { TabLayout } from '../../shared/command-layout'
import type { Run } from '../ApiProvider'
import { RunHistoryPanel } from './RunHistoryPanel'
import { RunLabel } from './RunLabel'
import { RunningIndicator } from './RunningIndicator'
import { runFailed, runStatus } from './runStatus'
import { statusColor } from './statusColor'
import type { StopForRun } from './useCommandActions'

export function RunHistoryTabs({ runs, stopFor, targetFor }: {
  runs: Run[]
  stopFor: StopForRun
  targetFor?: (run: Run) => { title: string; identity?: string }
}) {
  const items = runs.map((run, index) => {
    const target = targetFor?.(run)
    return {
      id: run.id, run, title: target?.title,
      number: index + 1,
      label: target ? <RunLabel run={run} number={index + 1} {...target} /> : <Box component="span" sx={{ textAlign: 'left', width: '100%', fontWeight: 600, textTransform: 'none' }}>
        <Box component="span" sx={{ display: 'block', color: runFailed(run) ? statusColor('error') : 'inherit' }}>
          <RunningIndicator running={run.status === 'running'} />
          Run {index + 1} · {runStatus(run)}
        </Box>
        {run.startedAt && <Typography component="time" dateTime={run.startedAt} variant="caption" sx={{ display: 'block', pl: '14px', color: 'text.secondary', fontWeight: 400 }}>
          {new Date(run.startedAt).toLocaleString()}
        </Typography>}
      </Box>,
    }
  }).reverse()
  return <TabLayout stackOnMobile orientation="vertical" label="Run history" items={items}
    renderPanel={({ run, number, title }, active) => active &&
      <RunHistoryPanel title={title} run={run} number={number} stopFor={stopFor} />} />
}
