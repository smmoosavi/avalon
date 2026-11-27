import { useState } from 'react'
import Button from '@mui/material/Button'
import Box from '@mui/material/Box'
import Container from '@mui/material/Container'
import Paper from '@mui/material/Paper'
import Stack from '@mui/material/Stack'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import { useMutation, useQuery } from '@tanstack/react-query'
import { api, token } from './api'

export default function App() {
  const [message, setMessage] = useState('Hello from the browser')
  const [reply, setReply] = useState<string>()
  const status = useQuery({
    queryKey: ['status'],
    queryFn: ({ signal }) => api.status.query(undefined, { signal }),
    retry: false,
  })
  const echo = useMutation({
    mutationFn: (value: string) => api.echo.mutate({ message: value }),
    onSuccess: (data) => setReply(data.message),
  })

  return (
    <Container component="main" maxWidth={false} sx={{ maxWidth: 740, px: { xs: 3, sm: 3 }, py: 8 }}>
      <Typography component="p" sx={{ my: 1.5, color: 'primary.dark', textTransform: 'uppercase', letterSpacing: '0.12em', fontSize: '0.75rem', lineHeight: 1.6 }}>
        Development scaffold
      </Typography>
      <Typography component="h1" sx={{ my: 1, fontSize: 'clamp(2rem, 6vw, 3rem)', fontWeight: 700, letterSpacing: '-0.04em' }}>
        Command Center
      </Typography>
      <Typography component="p" color="text.secondary" sx={{ my: 2, lineHeight: 1.6 }}>
        A small connection check for the web app and Bun backend.
      </Typography>

      <Paper component="section" variant="outlined" aria-labelledby="connection-title" sx={{ mt: 3, p: 3, borderRadius: 2 }}>
        <Typography component="h2" id="connection-title" sx={{ mb: 2, fontSize: '1.1rem', fontWeight: 700 }}>
          Backend connection
        </Typography>
        <Box role="status">
          <Typography component="p" color={status.isError ? 'error.main' : 'success.main'} sx={{ my: 2, minHeight: '1.6em', lineHeight: 1.6 }}>
            {!token ? 'Open the token URL printed in the terminal to connect.'
              : status.isError ? 'Connection failed. Open the latest token URL from the terminal, or check that the server is running.'
              : status.data ? 'Connected through tRPC' : ''}
          </Typography>
          <Box component="dl" sx={{ my: 1.75, fontSize: '0.875rem' }}>
            {[
              ['Server', status.data?.name],
              ['Runtime', status.data?.runtime],
              ['Server time', status.data?.time],
            ].map(([label, value]) => (
              <Stack key={label} direction="row" useFlexGap sx={{ flexWrap: 'wrap', rowGap: 1, columnGap: 3, mb: 1.25 }}>
                <Box component="dt" sx={{ color: 'text.secondary', minWidth: 90 }}>{label}</Box>
                <Box component="dd" sx={{ m: 0, overflowWrap: 'anywhere' }}>{value ?? '—'}</Box>
              </Stack>
            ))}
          </Box>
        </Box>
        <Button type="button" onClick={() => {
          if (!status.isFetching) void status.refetch()
        }} aria-disabled={status.isFetching}>
          Check connection
        </Button>
      </Paper>

      <Paper component="section" variant="outlined" aria-labelledby="echo-title" sx={{ mt: 3, p: 3, borderRadius: 2 }}>
        <Typography component="h2" id="echo-title" sx={{ mb: 2, fontSize: '1.1rem', fontWeight: 700 }}>
          Send a message
        </Typography>
        <Typography component="p" sx={{ my: 2, lineHeight: 1.6 }}>The backend validates your message and sends it back.</Typography>
        <Stack component="form" spacing={1.5} onSubmit={(event) => {
          event.preventDefault()
          if (!echo.isPending && message.trim()) echo.mutate(message)
        }}>
          <TextField id="message" label="Message" value={message} required fullWidth size="small"
            slotProps={{ htmlInput: { maxLength: 200 } }}
            onChange={(event) => setMessage(event.target.value)} />
          <Button type="submit" disabled={!message.trim()} aria-disabled={echo.isPending || !message.trim()}>
            Send to backend
          </Button>
        </Stack>
        <Box role="status" sx={{ minHeight: '3.6em', display: 'flow-root' }}>
          {echo.isError && <Typography component="p" color="error.main" sx={{ my: 2, lineHeight: 1.6, overflowWrap: 'anywhere' }}>Request failed: {echo.error.message}</Typography>}
          {!echo.isError && reply !== undefined && <Typography component="p" sx={{ my: 2, lineHeight: 1.6, overflowWrap: 'anywhere' }}>Backend replied: {reply}</Typography>}
        </Box>
      </Paper>
      <Typography component="p" color="text.secondary" sx={{ mt: 3, fontSize: '0.875rem', lineHeight: 1.6 }}>
        Terminal sessions and command execution will be added later.
      </Typography>
    </Container>
  )
}
