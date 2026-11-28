import { expect, test } from 'bun:test'
import { createTRPCClient, httpSubscriptionLink } from '@trpc/client'
import { EventSource } from 'eventsource'
import type { AppRouter } from '../../server/router'
import { createServer } from '../../server/http'
import { CommandOutputSource } from './index'

test('adapter reads authenticated retained command output through the real tRPC subscription', async () => {
  const instance = createServer({ port: 0 })
  try {
    const { id } = instance.commands.start({ executable: 'bash', args: ['-c', "printf 'header\\n\\033[31mold footer\\033[0m\\n'; printf '\\033[1A\\033[2K\\033[31mhello 🌍\\033[0m\\n'; exit 3"] })
    const client = createTRPCClient<AppRouter>({ links: [httpSubscriptionLink({
      url: new URL('/api/trpc', instance.server.url).href,
      EventSource,
      eventSourceOptions: { fetch: (url, init) => fetch(url, {
        ...init, headers: { ...init.headers, Authorization: `Bearer ${instance.token}` },
      }) },
    })] })
    const source = new CommandOutputSource(client.commands.output, id)
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => { detach(); reject(new Error('Output timed out')) }, 3000)
      const detach = source.subscribe(() => {
        if (source.getSnapshot().state === 'active') return
        clearTimeout(timeout)
        detach()
        resolve()
      })
    })
    const snapshot = source.getSnapshot()
    expect(snapshot.state).toBe('completed')
    expect(snapshot.message).toBe('Command exited with code 3.')
    expect(snapshot.items.flatMap(item => item.runs).map(run => run.text).join('')).toBe('header\nhello 🌍\n')
    expect(snapshot.items[1]!.runs[0]!.style.color).toBe('rgb(187, 0, 0)')
  } finally { await instance.close() }
})
