import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { api } from './api'

export default function App() {
  const [message, setMessage] = useState('Hello from the browser')
  const status = useQuery({
    queryKey: ['status'],
    queryFn: ({ signal }) => api.status.query(undefined, { signal }),
    retry: false,
  })
  const echo = useMutation({
    mutationFn: (value: string) => api.echo.mutate({ message: value }),
  })

  return (
    <main>
      <p className="eyebrow">Development scaffold</p>
      <h1>Command Center</h1>
      <p className="intro">A small connection check for the web app and Bun backend.</p>

      <section aria-labelledby="connection-title">
        <h2 id="connection-title">Backend connection</h2>
        <div role="status">
          {status.isPending && <p>Connecting…</p>}
          {status.isError && <p className="error">Connection failed: {status.error.message}</p>}
          {status.data && <>
            <p className="connected">Connected through tRPC</p>
            <dl>
              <div><dt>Server</dt><dd>{status.data.name}</dd></div>
              <div><dt>Runtime</dt><dd>{status.data.runtime}</dd></div>
              <div><dt>Server time</dt><dd>{status.data.time}</dd></div>
            </dl>
          </>}
        </div>
        <button type="button" onClick={() => void status.refetch()} disabled={status.isFetching}>
          {status.isFetching ? 'Checking…' : 'Check connection'}
        </button>
      </section>

      <section aria-labelledby="echo-title">
        <h2 id="echo-title">Send a message</h2>
        <p>The backend validates your message and sends it back.</p>
        <form onSubmit={(event) => {
          event.preventDefault()
          echo.mutate(message)
        }}>
          <label htmlFor="message">Message</label>
          <input id="message" value={message} maxLength={200} required
            onChange={(event) => setMessage(event.target.value)} />
          <button type="submit" disabled={echo.isPending || !message.trim()}>
            {echo.isPending ? 'Sending…' : 'Send to backend'}
          </button>
        </form>
        <div role="status">
          {echo.isError && <p className="error">Request failed: {echo.error.message}</p>}
          {echo.isSuccess && <p className="reply">Backend replied: {echo.data.message}</p>}
        </div>
      </section>
      <p className="footnote">Terminal sessions and command execution will be added later.</p>
    </main>
  )
}
