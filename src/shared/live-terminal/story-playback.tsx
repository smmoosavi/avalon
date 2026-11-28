import { Box, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material'
import { useEffect, useState, type ReactNode } from 'react'

export type PlaybackStep<T> = { type: 'delay'; ms: number } | { type: 'item'; value: T }

/** Story-only playback. StrictMode cleanup cancels the pending delivery. */
export function StoryPlayback<T>({ steps, deliver, children }: {
  steps: readonly PlaybackStep<T>[]
  deliver: (item: T) => void
  children: ReactNode
}) {
  const [arrived, setArrived] = useState(0)
  useEffect(() => {
    let index = 0
    let timer: ReturnType<typeof setTimeout>
    const advance = () => {
      const step = steps[index]
      if (!step) return
      timer = setTimeout(() => {
        if (step.type === 'item') deliver(step.value)
        setArrived(++index)
        advance()
      }, step.type === 'delay' ? step.ms : 0)
    }
    advance()
    return () => clearTimeout(timer)
  }, [steps, deliver])

  return <Box>
    {children}
    <PlaybackItems steps={steps} arrived={arrived} />
  </Box>
}

export function PlaybackItems<T>({ steps, arrived }: { steps: readonly PlaybackStep<T>[]; arrived: number }) {
  return <Box>
    <Typography component="h2" variant="subtitle2" sx={{ mt: 3 }}>Playback items</Typography>
    <Typography variant="caption">Chunks and delays in delivery order. Escapes and newlines are shown literally.</Typography>
    <Box sx={{ maxHeight: 360, overflow: 'auto', mt: 1 }}>
      <Table size="small" aria-label="Playback items">
        <TableHead><TableRow><TableCell>Step</TableCell><TableCell>State</TableCell><TableCell>Item</TableCell></TableRow></TableHead>
        <TableBody>{steps.map((step, index) => <TableRow key={index} data-step={index} data-arrived={index < arrived}>
          <TableCell>{index + 1}</TableCell>
          <TableCell>{index < arrived ? (step.type === 'delay' ? 'Elapsed' : 'Arrived') : index === arrived && step.type === 'delay' ? 'Waiting' : 'Queued'}</TableCell>
          <TableCell><Box component="pre" sx={{ m: 0, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontSize: 'inherit' }}>
            {step.type === 'delay' ? `Delay ${step.ms} ms` : JSON.stringify(step.value, null, 2)}
          </Box></TableCell>
        </TableRow>)}</TableBody>
      </Table>
    </Box>
  </Box>
}
