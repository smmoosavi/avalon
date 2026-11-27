import { useState } from 'react'
import Button from '@mui/material/Button'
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
    <main>
      <p className="eyebrow">Development scaffold</p>
      <h1>Command Center</h1>
      <p className="intro">A small connection check for the web app and Bun backend.</p>

      <section aria-labelledby="connection-title">
        <h2 id="connection-title">Backend connection</h2>
        <div role="status">
          <p className={status.isError ? 'error connection-message' : 'connected connection-message'}>
            {!token ? 'Open the token URL printed in the terminal to connect.'
              : status.isError ? 'Connection failed. Open the latest token URL from the terminal, or check that the server is running.'
              : status.data ? 'Connected through tRPC' : ''}
          </p>
          <dl>
            <div><dt>Server</dt><dd>{status.data?.name ?? '—'}</dd></div>
            <div><dt>Runtime</dt><dd>{status.data?.runtime ?? '—'}</dd></div>
            <div><dt>Server time</dt><dd>{status.data?.time ?? '—'}</dd></div>
          </dl>
        </div>
        <Button type="button" onClick={() => {
          if (!status.isFetching) void status.refetch()
        }} aria-disabled={status.isFetching}>
          Check connection
        </Button>
      </section>

      <section aria-labelledby="echo-title">
        <h2 id="echo-title">Send a message</h2>
        <p>The backend validates your message and sends it back.</p>
        <form onSubmit={(event) => {
          event.preventDefault()
          if (!echo.isPending && message.trim()) echo.mutate(message)
        }}>
          <label className="message-label" htmlFor="message">Message</label>
          <input className="message-input" id="message" value={message} maxLength={200} required
            onChange={(event) => setMessage(event.target.value)} />
          <Button type="submit" disabled={!message.trim()} aria-disabled={echo.isPending || !message.trim()}>
            Send to backend
          </Button>
        </form>
        <div role="status" className="echo-result">
          {echo.isError && <p className="error">Request failed: {echo.error.message}</p>}
          {!echo.isError && reply !== undefined && <p className="reply">Backend replied: {reply}</p>}
        </div>
      </section>
      <p className="footnote">Terminal sessions and command execution will be added later.</p>
    </main>
  )
}
