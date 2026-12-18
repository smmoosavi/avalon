import { Box, Typography } from '@mui/material'
import { TabLayout } from '../../shared/command-layout'
import type { Run } from '../ApiProvider'
import { RunHistoryPanel } from './RunHistoryPanel'
import { RunningIndicator } from './RunningIndicator'
import { runFailed, runStatus } from './runStatus'
import type { StopForRun } from './useCommandActions'

export function RunHistoryTabs({ runs, stopFor, showTarget }: { runs: Run[]; stopFor: StopForRun; showTarget?: boolean }) {
  const items = runs.map((run, index) => ({
    id: run.id, run,
    number: index + 1,
    label: <Box component="span" sx={{ textAlign: 'left', width: '100%', fontWeight: 600, textTransform: 'none' }}>
      {showTarget && <Typography component="span" variant="subtitle2" sx={{ display: 'block', fontWeight: 650, lineHeight: 1.45 }}>
        {run.definition
          ? <>
              {run.definition.projectId}/{run.definition.fileId}/{run.definition.commandId}{' '}
              <Typography component="span" variant="caption" color="text.secondary">
                ({run.definition.directory})
              </Typography>
            </>
          : 'Raw run ' + run.id}
      </Typography>}
      <Box component="span" sx={{ display: 'block', color: runFailed(run) ? 'error.dark' : 'inherit' }}>
        <RunningIndicator running={run.status === 'running'} />
        Run {index + 1} · {runStatus(run)}
      </Box>
      {run.startedAt && <Typography component="time" dateTime={run.startedAt} variant="caption" sx={{ display: 'block', pl: '14px', color: 'text.secondary', fontWeight: 400 }}>
        {new Date(run.startedAt).toLocaleString()}
      </Typography>}
    </Box>,
  })).reverse()
  return <TabLayout stackOnMobile orientation="vertical" label="Run history" items={items}
    renderPanel={({ run, number }, active) => active &&
      <RunHistoryPanel run={run} number={number} stopFor={stopFor} />} />
}
