import { useCallback, useMemo, useRef, useSyncExternalStore } from 'react'
import { useWireState } from '@forminator/react-wire'
import { Box, Button, Container, Paper, Stack, TextField, Typography } from '@mui/material'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { CommandInfo, StartCommand } from '../../server/commands/manager'
import { LiveTerminal, type TerminalOutputSource } from '../../shared/live-terminal'
import { shellCommand } from './shell-command'

/** App integration boundary; fixtures need neither browser authentication nor a server. */
export interface CommandRunnerData {
  list(signal: AbortSignal): Promise<CommandInfo[]>
  start(command: StartCommand): Promise<{ id: string }>
  stop(id: string): Promise<unknown>
  source(id: string): TerminalOutputSource
}

function commandStatus(command: CommandInfo) {
  if (command.error) return `Failed: ${command.error}`
  if (command.status === 'exited') return command.signal !== null
    ? `Ended with signal ${command.signal}` : `Exited with code ${command.exitCode}`
  return command.status === 'stopping' ? 'Stopping' : 'Running'
}

export function CommandRunner({ data, hasToken = true }: { data: CommandRunnerData; hasToken?: boolean }) {
  const [command, setCommand] = useWireState(null, '')
  const [selection, setSelection] = useWireState(null, 'latest')
  const [validation, setValidation] = useWireState(null, '')
  const queryClient = useQueryClient()
  const queryKey = ['commands']
  const commands = useQuery({ queryKey, queryFn: ({ signal }) => data.list(signal), retry: false, refetchInterval: 1500 })
  const sources = useMemo(() => new Map<string, TerminalOutputSource>(), [data])
  const launchLock = useRef(false)
  const stopLock = useRef(false)
  const selectedId = selection === 'latest' ? commands.data?.at(-1)?.id : selection
  const selected = commands.data?.find(item => item.id === selectedId)
  const source = useMemo(() => {
    if (!selectedId) return undefined
    let source = sources.get(selectedId)
    if (!source) {
      source = data.source(selectedId)
      sources.set(selectedId, source)
    }
    return source
  }, [data, selectedId, sources])
  const subscribe = useCallback((listener: () => void) => source?.subscribe(listener) ?? (() => {}), [source])
  const getSnapshot = useCallback(() => source?.getSnapshot() ?? null, [source])
  const output = useSyncExternalStore(subscribe, getSnapshot)
  const refresh = () => { void queryClient.invalidateQueries({ queryKey }) }
  const launch = useMutation({
    mutationFn: (value: string) => data.start(shellCommand(value)),
    onSuccess: ({ id }) => { setSelection(id); refresh() },
    onSettled: () => { launchLock.current = false },
  })
  const stop = useMutation({
    mutationFn: (id: string) => data.stop(id),
    onSuccess: refresh,
    onSettled: () => { stopLock.current = false },
  })

  return <Container component="main" maxWidth="md" sx={{ py: 5 }}>
    <Typography variant="h4" component="h1" sx={{ fontWeight: 700, mb: 1 }}>Command Center</Typography>
    <Typography color="text.secondary" sx={{ mb: 3 }}>Run a command and follow its output.</Typography>
    <Paper component="section" variant="outlined" sx={{ p: 3 }} aria-label="Run a command">
      <Stack component="form" noValidate spacing={2} onSubmit={event => {
        event.preventDefault()
        if (launchLock.current) return
        if (!command.trim()) { setValidation('Enter a command to run.'); return }
        setValidation('')
        launchLock.current = true
        launch.mutate(command)
      }}>
        <TextField label="Command" value={command} fullWidth autoComplete="off" multiline rows={3}
          onChange={event => { setCommand(event.target.value); setValidation('') }}
          helperText="Runs through /bin/sh -c without a login shell. Quotes, pipes and redirects are supported. Use output-only commands." />
        <Box><Button type="submit" variant="contained" disabled={launch.isPending || !hasToken}>Run</Button></Box>
      </Stack>
      <Box role="status" sx={{ minHeight: '3em', pt: 1, color: 'error.main', overflowWrap: 'anywhere' }}>
        {validation || (launch.isError ? `Could not run command: ${launch.error.message}` : '')}
      </Box>
    </Paper>
    <Paper component="section" variant="outlined" sx={{ mt: 3, p: 3 }} aria-label="Commands and output">
      <Typography component="h2" variant="h6" sx={{ mb: 2 }}>Commands</Typography>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: { sm: 'center' } }}>
        <TextField select label="View command" fullWidth value={selectedId ?? ''}
          slotProps={{ select: { native: true } }} onChange={event => setSelection(event.target.value)}>
          <option value="">Detached</option>
          {selectedId && !selected && <option value={selectedId}>New command</option>}
          {(commands.data ?? []).map(item => <option key={item.id} value={item.id}>
            {item.label} · {commandStatus(item)} · {item.id.slice(0, 8)}
          </option>)}
        </TextField>
        <Button disabled={!selectedId || stop.isPending || output?.state === 'completed' || (selected && selected.status !== 'running')}
          onClick={() => {
            if (!selectedId || stopLock.current) return
            stopLock.current = true
            stop.mutate(selectedId)
          }}>Stop</Button>
      </Stack>
      <Box role="status" aria-label="Command status" sx={{ minHeight: '3em', pt: 1, overflowWrap: 'anywhere' }}>
        {output?.state === 'completed' ? output.message ?? 'Output complete.'
          : selected ? commandStatus(selected) : selectedId ? 'Fetching command status.' : 'No command selected.'}
      </Box>
      <Box role="status" sx={{ minHeight: '1.6em', color: 'error.main', overflowWrap: 'anywhere' }}>
        {!hasToken ? 'Open the token URL printed in the terminal to connect.' : commands.isError
          ? `Could not load commands: ${commands.error.message} Open the latest token URL or check the server.` : ''}
      </Box>
      <Box role="status" sx={{ minHeight: '1.6em', color: 'error.main' }}>
        {stop.isError && stop.variables === selectedId ? `Could not stop command: ${stop.error.message}` : ''}
      </Box>
      {source && <LiveTerminal source={source} />}
      <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
        Switching commands or choosing Detached keeps commands running. Output remains available until the backend restarts. Stop ends the selected command.
      </Typography>
    </Paper>
  </Container>
}
