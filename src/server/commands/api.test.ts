import { expect, test } from 'bun:test'
import { createTRPCClient, httpBatchLink, httpSubscriptionLink, splitLink } from '@trpc/client'
import { EventSource } from 'eventsource'
import type { AppRouter } from '../router'
import { createServer } from '../http'
import type { CommandEvent } from './output-store'

function client(url: string, token: string) {
  const headers = { Authorization: `Bearer ${token}` }
  return createTRPCClient<AppRouter>({ links: [splitLink({
    condition: (operation) => operation.type === 'subscription',
    true: httpSubscriptionLink({
      url, EventSource,
      eventSourceOptions: { fetch: (url, init) => fetch(url, { ...init, headers: { ...init.headers, ...headers } }) },
    }),
    false: httpBatchLink({ url, headers }),
  })] })
}

type Client = ReturnType<typeof client>
function output(api: Client, id: string, afterSequence = 0, lastEventId?: string) {
  return new Promise<CommandEvent[]>((resolve, reject) => {
    const events: CommandEvent[] = []
    const subscription = api.commands.output.subscribe({ id, afterSequence, lastEventId }, {
      onData(event) { events.push(event.data) },
      onComplete() { clearTimeout(timeout); resolve(events) },
      onError(error) { clearTimeout(timeout); reject(error) },
    })
    const timeout = setTimeout(() => { reject(new Error('Output timed out')); subscription.unsubscribe() }, 3000)
  })
}

const decode = (events: CommandEvent[]) => Buffer.concat(events.flatMap((event) =>
  event.type === 'output' ? [Buffer.from(event.data, 'base64')] : [])).toString()

test('rejects invalid command inputs and replay cursors before running commands', async () => {
  const instance = createServer({ port: 0 })
  try {
    const api = client(new URL('/api/trpc', instance.server.url).href, instance.token)
    for (const input of [
      { executable: '' },
      { executable: 'echo', cwd: '' },
      { executable: 'echo', label: '' },
      ...[0, 1001, 1.5].flatMap(value => [
        { executable: 'echo', cols: value },
        { executable: 'echo', rows: value },
      ]),
    ]) {
      await expect(api.commands.start.mutate(input)).rejects.toMatchObject({ data: { code: 'BAD_REQUEST' } })
    }
    const id = crypto.randomUUID()
    await expect(api.commands.stop.mutate({ id: 'invalid' })).rejects.toMatchObject({ data: { code: 'BAD_REQUEST' } })
    await expect(api.commands.write.mutate({ id, data: 'x'.repeat(64 * 1024 + 1) }))
      .rejects.toMatchObject({ data: { code: 'BAD_REQUEST' } })
    for (const cursor of [-1, 0.5, Number.MAX_SAFE_INTEGER + 1]) {
      await expect(output(api, id, cursor)).rejects.toMatchObject({ data: { code: 'BAD_REQUEST' } })
    }
    for (const cursor of ['', '-1', '1.5', '1e2', String(Number.MAX_SAFE_INTEGER + 1)]) {
      await expect(output(api, id, 0, cursor)).rejects.toMatchObject({ data: { code: 'BAD_REQUEST' } })
    }
    expect(instance.commands.list()).toEqual([])
  } finally {
    await instance.close()
  }
})

test('all six authenticated APIs work over HTTP and SSE, with finished output replay and cursors', async () => {
  const instance = createServer({ port: 0 })
  try {
    const api = client(new URL('/api/trpc', instance.server.url).href, instance.token)
    const { id } = await api.commands.start.mutate({
      executable: 'bash', args: ['-c', "printf ready; read -r line; stty size; printf 'answer:%s' \"$line\""],
      label: 'interactive test',
    })
    expect((await api.commands.list.query())[0]).toMatchObject({ id, label: 'interactive test', status: 'running' })
    await api.commands.resize.mutate({ id, cols: 99, rows: 31 })
    const live = output(api, id)
    await api.commands.write.mutate({ id, data: 'hello\n' })
    const events = await live
    expect(decode(events)).toContain('answer:hello')
    expect(decode(events)).toContain('31 99')
    expect(events.at(-1)).toMatchObject({ type: 'exit', exitCode: 0 })
    expect(await output(api, id)).toEqual(events)
    expect(await output(api, id, events[0]!.sequence)).toEqual(events.slice(1))
    expect(await output(api, id, 0, String(events[0]!.sequence))).toEqual(events.slice(1))
    expect(await output(api, id, events.at(-1)!.sequence)).toEqual([])
    await expect(api.commands.write.mutate({ id, data: 'late' })).rejects.toThrow('no longer accepting input')
    await expect(api.commands.resize.mutate({ id, cols: 0, rows: 24 })).rejects.toThrow()
    const sleeper = await api.commands.start.mutate({ executable: 'sleep', args: ['60'] })
    const stopping = output(api, sleeper.id)
    await api.commands.stop.mutate(sleeper)
    await stopping
    await api.commands.stop.mutate(sleeper)
    expect((await api.commands.list.query()).map((command) => command.status)).toEqual(['exited', 'exited'])
    await expect(api.commands.stop.mutate({ id: crypto.randomUUID() })).rejects.toThrow('Command not found')
    await expect(output(api, id, 9999)).rejects.toThrow('cursor is ahead')
  } finally {
    await instance.close()
  }
})

test('SSE unsubscribe does not kill the command and reconnect replays everything', async () => {
  const instance = createServer({ port: 0 })
  try {
    const api = client(new URL('/api/trpc', instance.server.url).href, instance.token)
    const { id } = await api.commands.start.mutate({ executable: 'bash', args: ['-c', 'printf ready; read -r line; printf done'] })
    await new Promise<void>((resolve, reject) => {
      const subscription = api.commands.output.subscribe({ id }, {
        onData() { subscription.unsubscribe(); resolve() },
        onError: reject,
      })
    })
    expect((await api.commands.list.query())[0]?.status).toBe('running')
    await api.commands.write.mutate({ id, data: '\n' })
    expect(decode(await output(api, id))).toContain('done')
  } finally {
    await instance.close()
  }
})

test('unauthenticated requests cannot launch commands or read their output', async () => {
  const instance = createServer({ port: 0 })
  try {
    const response = await fetch(new URL('/api/trpc/commands.start', instance.server.url), {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ executable: 'sleep', args: ['60'] }),
    })
    expect(response.status).toBe(401)
    expect(instance.commands.list()).toEqual([])
    const api = client(new URL('/api/trpc', instance.server.url).href, instance.token)
    const { id } = await api.commands.start.mutate({ executable: 'echo', args: ['secret output'] })
    expect((await fetch(new URL(`/api/trpc/commands.output?input=${encodeURIComponent(JSON.stringify({ id }))}`, instance.server.url))).status).toBe(401)
  } finally {
    await instance.close()
  }
})

test('retention failure reaches the typed SSE client as a terminal error', async () => {
  const instance = createServer({ port: 0, outputStore: {
    async append() { throw new Error('Storage unavailable') },
    async *read() {},
  } })
  try {
    const api = client(new URL('/api/trpc', instance.server.url).href, instance.token)
    const { id } = await api.commands.start.mutate({ executable: 'bash', args: ['-c', 'read -r line; printf done'] })
    const live = output(api, id)
    void live.catch(() => {})
    await api.commands.write.mutate({ id, data: '\n' })
    await expect(live).rejects.toThrow('Output retention failed')
    await expect(output(api, id)).rejects.toThrow('Output retention failed')
  } finally {
    await instance.close()
  }
})

test('app shell adapter runs an unchanged quoted pipeline through authenticated API and live output source', async () => {
  const { shellCommand } = await import('../../client/command-runner/shell-command')
  const { CommandOutputSource } = await import('../../client/command-output/CommandOutputSource')
  const instance = createServer({ port: 0 })
  try {
    const api = client(new URL('/api/trpc', instance.server.url).href, instance.token)
    const command = `printf '%s\\n' 'hello quoted world' | tr 'a-z' 'A-Z'; sleep 0.2; printf '%s\\n' 'finished safely'`
    const { id } = await api.commands.start.mutate(shellCommand(command))
    const source = new CommandOutputSource(api.commands.output, id)
    const seen: string[] = []
    let detach = () => {}
    let timeout: ReturnType<typeof setTimeout> | undefined
    try {
      await new Promise<void>((resolve, reject) => {
        timeout = setTimeout(() => reject(new Error('Shell output timed out')), 3000)
        detach = source.subscribe(() => {
          const snapshot = source.getSnapshot()
          seen.push(snapshot.items.map(item => item.runs.map(run => run.text).join('')).join(''))
          if (snapshot.state === 'failed') reject(new Error(snapshot.message))
          if (snapshot.state === 'completed') resolve()
        })
      })
      expect(seen.some(text => text.includes('HELLO QUOTED WORLD') && !text.includes('finished safely'))).toBe(true)
      expect(seen.at(-1)).toContain('finished safely')
      expect(source.getSnapshot()).toMatchObject({ state: 'completed', message: 'Command exited with code 0.' })
      expect((await api.commands.list.query())[0]).toMatchObject({ executable: '/bin/sh', args: ['-c', command], status: 'exited' })
    } finally {
      clearTimeout(timeout)
      detach()
    }
  } finally {
    await instance.close()
  }
})

test('raw launches merge inherited env, resolve relative PATH and retain only redacted metadata', async () => {
  const { mkdtemp, mkdir, writeFile, rm } = await import('node:fs/promises')
  const root = await mkdtemp('/tmp/command-env-')
  const instance = createServer({ port: 0 })
  try {
    await mkdir(root + '/bin')
    await writeFile(root + '/bin/probe', '#!/bin/sh\nprintf "%s|%s|%s|%s" "$HOME" "$PATH" "$CODE" "$1"', { mode: 0o700 })
    const api = client(new URL('/api/trpc', instance.server.url).href, instance.token)
    const { id } = await api.commands.start.mutate({
      executable: 'probe', cwd: root, args: ['007 $(false)'], env: { PATH: 'bin', CODE: '008' },
      redact: { args: [0], env: ['CODE'] },
    })
    expect(decode(await output(api, id))).toBe(process.env.HOME + '|bin|008|007 $(false)')
    expect(await api.commands.list.query()).toMatchObject([{
      executable: 'probe', args: ['[redacted]'], env: { PATH: 'bin', CODE: '[redacted]' },
    }])
  } finally {
    await instance.close()
    await rm(root, { recursive: true, force: true })
  }
})

test('invalid launch values and spawn failures leave no run or input-bearing errors', async () => {
  const instance = createServer({ port: 0 })
  try {
    const api = client(new URL('/api/trpc', instance.server.url).href, instance.token)
    const changes: Partial<import("./manager").StartCommand>[] = [
      { args: ['private\0'] }, { executable: 'private\0' }, { cwd: 'private\0' },
      { env: { CODE: 'private\0' } }, { env: { 'BAD-NAME': 'private' } },
      { env: { SUDO_ASKPASS: 'private' } }, { env: { PATH: '/missing/private' } },
      { cwd: '/missing/private' }, { executable: '/missing/private' },
      { args: ['private'.repeat(25000)] },
    ]
    for (const change of changes) {
      const result = await api.commands.start.mutate({ executable: 'true', ...change }).catch(error => error)
      expect(result).toMatchObject({ data: { code: 'BAD_REQUEST' } })
      expect(JSON.stringify(result.shape)).not.toContain('private')
    }
    expect(instance.commands.list()).toEqual([])
  } finally {
    await instance.close()
  }
})
