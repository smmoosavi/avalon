import { resolveCommandViewer } from '../../shared/command-configuration/resolution'
import { ActiveConfiguration } from '../configuration/active'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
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
    const [raw] = await api.commands.list.query()
    expect(raw).toMatchObject({ id, label: 'interactive test', status: 'running' })
    expect(raw).not.toHaveProperty('revision')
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

test('authenticated API preserves a quoted shell pipeline and streams its live output', async () => {
  const { CommandOutputSource } = await import('../../client/command-output/CommandOutputSource')
  const instance = createServer({ port: 0 })
  try {
    const api = client(new URL('/api/trpc', instance.server.url).href, instance.token)
    const command = `printf '%s\\n' 'hello quoted world' | tr 'a-z' 'A-Z'; sleep 0.2; printf '%s\\n' 'finished safely'`
    const { id } = await api.commands.start.mutate({ executable: '/bin/sh', args: ['-c', command], label: command })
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

const definitions = `version = 1
id = "tasks"
cwd = "work"

[commands.literal]
inputs.code.label = "Code"
inputs.text = { label = "Text", secret = true }
env.CODE.input = "code"
env.PATH = "bin"
run.executable = "probe"
run.args = [{ input = "text" }, { input = "code" }, { input = "text" }]

[commands.shell]
inputs.code.label = "Code"
env.CODE.input = "code"
run.shell = 'printf "%s" "$CODE" | cat'

[commands.script]
inputs.code.label = "Code"
run = { interpreter = "/bin/sh", script = "task.sh", args = [{ input = "code" }] }

[commands.wait]
run.shell = 'printf ready; read -r line; printf finished'

[commands.missing]
inputs.path.label = "Path"
env.PATH.input = "path"
run.executable = "sh"
`

async function withDefinitions(run: (api: Client, directory: string, root: string, server: ReturnType<typeof createServer>) => Promise<void>) {
  const directory = await mkdtemp('/tmp/command-definitions-')
  const root = directory + '/projects/site'
  const configuration = new ActiveConfiguration({ directory, explicit: true })
  const instance = createServer({ port: 0, configuration })
  try {
    await mkdir(root + '/work/bin', { recursive: true })
    await writeFile(root + '/commands.toml', definitions)
    await writeFile(root + '/work/bin/probe', '#!/bin/sh\nprintf "%s|%s|%s|%s" "$CODE" "$1" "$2" "$3"', { mode: 0o700 })
    await writeFile(root + '/task.sh', 'printf "%s|%s|%s" "$0" "$PWD" "$1"')
    expect(await configuration.reload()).toMatchObject({ ok: true })
    await run(client(new URL('/api/trpc', instance.server.url).href, instance.token), directory, root, instance)
  } finally {
    await instance.close()
    await rm(directory, { recursive: true, force: true })
  }
}

test('definition APIs require authentication and reject malformed, stale, removed and mismatched requests safely', () =>
  withDefinitions(async (api, directory, _root, server) => {
    const { revision } = await api.definitions.list.query()
    for (const action of ['list', 'reload', 'launch']) {
      const response = await fetch(new URL('/api/trpc/definitions.' + action, server.server.url), {
        method: action === 'list' ? 'GET' : 'POST',
      })
      expect(response.status).toBe(401)
    }
    const malformed = await fetch(new URL('/api/trpc/definitions.launch', server.server.url), {
      method: 'POST', headers: { Authorization: 'Bearer ' + server.token, 'Content-Type': 'application/json' },
      body: '{"inputs":{"code":private}}',
    })
    expect(malformed.status).toBe(400)
    expect(await malformed.text()).not.toContain('private')
    const definition = { directory, projectId: 'site', fileId: 'tasks', commandId: 'shell' }
    const request = { definition, revision, inputs: { code: 'private' } }
    const invalid = [
      null, {}, { ...request, revision: crypto.randomUUID() }, { ...request, extra: 'private' },
      ...[{}, [], null, undefined, { code: ['private'] }, { code: 'private\0' }, { code: 123 },
        { code: 'private', extra: 'private' }, { other: 'private' }].map(inputs => ({ ...request, inputs })),
      ...Object.keys(definition).map(key => ({ ...request, definition: { ...definition, [key]: 'other' } })),
      { ...request, definition: { ...definition, commandId: 'constructor' } },
      { ...request, definition: { ...definition, commandId: 'missing' }, inputs: { path: '/private/missing' } },
    ]
    for (const input of invalid) {
      const failure = await api.definitions.launch.mutate(input as typeof request).catch(error => error)
      expect(failure.data?.httpStatus).toBeOneOf([400, 404, 409])
      expect(JSON.stringify(failure.shape)).not.toContain('private')
    }
    expect(await api.commands.list.query()).toEqual([])
  }))

test('definition launches preserve whole inputs, script bases and shell env without leaking to run metadata', () =>
  withDefinitions(async (api, directory, root) => {
    const snapshot = await api.definitions.list.query()
    expect(snapshot.directory).toBe(directory)
    const text = '$(echo private) * " ;'
    const code = '000731'
    for (const commandId of ['literal', 'shell', 'script']) {
      const definition = { directory, projectId: 'site', fileId: 'tasks', commandId }
      const inputs: Record<string, string> = commandId === 'literal' ? { code, text } : { code }
      const { id } = await api.definitions.launch.mutate({ revision: snapshot.revision, definition, inputs })
      const expected = commandId === 'literal' ? [code, text, code, text].join('|')
        : commandId === 'shell' ? code : [root + '/task.sh', root + '/work', code].join('|')
      expect(decode(await output(api, id))).toBe(expected)
      expect((await api.commands.list.query()).at(-1)).toMatchObject({ id, definition, exitCode: 0 })
    }
    const runs = await api.commands.list.query()
    expect(JSON.stringify(runs)).not.toContain(code)
    expect(JSON.stringify(runs)).not.toContain('private')
    expect(runs[2].args).toEqual([root + '/task.sh', '[redacted]'])
    expect(await api.definitions.list.query()).toEqual(snapshot)
  }))

test('a broken fragment reload retains the resolved snapshot and active run', () =>
  withDefinitions(async (api, directory, root) => {
    const filename = root + '/commands.toml'
    const layout = `[layout.root]
id = "root"
type = "stack"
options.direction = "horizontal"
items = [{ size = "1fr", content = { ref = "panel" } }]

[layout.fragments.panel]
type = "viewer"
kind = "command"
options.commandId = "wait"
`
    await writeFile(filename, definitions + layout)
    expect(await api.definitions.reload.mutate()).toMatchObject({ ok: true })
    const snapshot = await api.definitions.list.query()
    const resolved = snapshot.projects[0].files[0].document.layout
    expect(resolved).toMatchObject({ items: [{ content: { id: 'panel', type: 'viewer' } }] })
    expect(resolved).not.toHaveProperty('fragments')
    const definition = { directory, projectId: 'site', fileId: 'tasks', commandId: 'wait' }
    const run = await api.definitions.launch.mutate({ definition, revision: snapshot.revision, inputs: {} })
    await writeFile(filename, definitions + layout.replace('ref = "panel"', 'ref = "missing"'))
    expect(await api.definitions.reload.mutate()).toMatchObject({ ok: false, errors: [{ code: 'reference' }] })
    expect(await api.definitions.list.query()).toEqual(snapshot)
    expect(await api.commands.list.query()).toMatchObject([{ ...run, status: 'running' }])
    await api.commands.write.mutate({ ...run, data: '\n' })
    expect(decode(await output(api, run.id))).toContain('finished')
  }))

test('failed reload preserves launches, edits invalidate submissions and removal retains running commands', () =>
  withDefinitions(async (api, directory, root) => {
    const filename = root + '/commands.toml'
    const snapshot = await api.definitions.list.query()
    const definition = { directory, projectId: 'site', fileId: 'tasks', commandId: 'wait' }
    const request = { definition, revision: snapshot.revision, inputs: {} }
    await writeFile(filename, 'version = 2')
    expect(await api.definitions.reload.mutate()).toMatchObject({ ok: false, errors: expect.any(Array) })
    expect(await api.definitions.list.query()).toEqual(snapshot)
    expect(await api.commands.list.query()).toEqual([])
    const first = await api.definitions.launch.mutate(request)
    await writeFile(filename, definitions.replace('read -r line', 'printf edited'))
    expect(await api.definitions.reload.mutate()).toMatchObject({ ok: true })
    await expect(api.definitions.launch.mutate(request)).rejects.toMatchObject({ data: { code: 'CONFLICT' } })
    const editedRevision = (await api.definitions.list.query()).revision
    const edited = await api.definitions.launch.mutate({ ...request, revision: editedRevision })
    expect(decode(await output(api, edited.id))).toBe('readyeditedfinished')
    await rm(filename)
    await api.definitions.reload.mutate()
    const removed = await api.definitions.list.query()
    await expect(api.definitions.launch.mutate({ ...request, revision: removed.revision }))
      .rejects.toMatchObject({ data: { code: 'NOT_FOUND' } })
    expect(await api.commands.list.query()).toMatchObject([
      { ...first, definition, revision: snapshot.revision, status: 'running' },
      { ...edited, definition, revision: editedRevision, status: 'exited' },
    ])
    await api.commands.write.mutate({ ...first, data: '\n' })
    expect(decode(await output(api, first.id))).toContain('finished')
  }))

test('privilege flags are definition-only and the legacy sudo string is rejected', () =>
  withDefinitions(async (api, _directory, root) => {
    for (const flags of [{ sudo: 'askpass' }, { sudo: true }, { root: true }]) {
      await expect(api.commands.start.mutate({ executable: 'true', ...flags })).rejects.toMatchObject({ data: { code: 'BAD_REQUEST' } })
    }
    await writeFile(root + '/commands.toml', definitions.replace('[commands.literal]', '[commands.literal]\nsudo = "askpass"'))
    expect(await api.definitions.reload.mutate()).toMatchObject({ ok: false })
    expect(await api.commands.list.query()).toEqual([])
  }))

test('definition askpass failure blocks the target even when it has its own PATH', () =>
  withDefinitions(async (api, directory, root) => {
    const original = process.env.PATH
    try {
      await writeFile(root + '/sudo', '#!/bin/sh\necho controlled-auth; exit 1', { mode: 0o700 })
      await writeFile(root + '/commands.toml', definitions.replace('[commands.literal]', '[commands.literal]\nsudo = true'))
      process.env.PATH = root + ':' + original
      const loaded = await api.definitions.reload.mutate()
      if (!loaded.ok) throw new Error('Expected valid definitions')
      const { id } = await api.definitions.launch.mutate({
        revision: loaded.revision, definition: { directory, projectId: 'site', fileId: 'tasks', commandId: 'literal' },
        inputs: { code: 'private', text: 'private' },
      })
      const events = await output(api, id)
      expect(decode(events)).toContain('controlled-auth')
      expect(decode(events)).not.toContain('private')
      expect(events.at(-1)).toMatchObject({ exitCode: 1 })
    } finally {
      process.env.PATH = original
    }
  }))

test('layout-only files resolve siblings independently against each listed snapshot', () =>
  withDefinitions(async (api, directory) => {
    const board = directory + '/projects/board'
    await mkdir(board)
    await writeFile(board + '/commands.toml', `version = 1
id = "monitor"

[layout.root]
type = "stack"
id = "root"
options.direction = "vertical"
items = [
  { size = "1fr", content.ref = "view-0" },
  { size = "1fr", content.ref = "view-1" },
  { size = "1fr", content.ref = "view-2" },
  { size = "1fr", content.ref = "view-3" },
  { size = "1fr", content.ref = "view-4" },
]

[layout.fragments]
view-0 = { type = "viewer", kind = "command", options.commandId = "local" }
view-1 = { type = "viewer", kind = "command", options = { fileId = "tools", commandId = "check" } }
view-2 = { type = "viewer", kind = "command", options = { projectId = "absent", fileId = "tasks", commandId = "shell" } }
view-3 = { type = "viewer", kind = "command", options = { projectId = "site", fileId = "tasks", commandId = "constructor" } }
view-4 = { type = "viewer", kind = "command", options = { projectId = "site", fileId = "tasks", commandId = "shell" } }
`)
    async function reload() {
      expect(await api.definitions.reload.mutate()).toMatchObject({ ok: true })
      const snapshot = await api.definitions.list.query()
      const [owner, site] = snapshot.projects
      expect(site.files[0].document.layout).toBeUndefined()
      const { document, paths } = owner.files[0]
      expect(document.commands).toEqual({})
      expect(paths.commands).toEqual({})
      const layout = document.layout
      if (layout?.type !== 'stack') throw new Error('Expected the monitoring layout')
      const viewers = layout.items.map(({ content }) => {
        if (content.type !== 'viewer') throw new Error('Expected a command viewer')
        return resolveCommandViewer(snapshot, { projectId: owner.id, fileId: document.id }, content.options)
      })
      return { viewers, revision: snapshot.revision }
    }
    const first = await reload()
    expect(first.viewers.map(viewer => viewer.target?.command.title)).toEqual([
      undefined, undefined, undefined, undefined, 'shell',
    ])
    expect(first.viewers[0].definition).toEqual({ directory, projectId: 'board', fileId: 'monitor', commandId: 'local' })
    await writeFile(board + '/extra.commands.toml', 'version = 1\nid = "tools"\ncommands.check.run.shell = "echo"')
    const { viewers, revision } = await reload()
    expect(viewers[1].definition).toEqual({ directory, projectId: 'board', fileId: 'tools', commandId: 'check' })
    expect(viewers[1].target?.command.title).toBe('check')
    expect(await api.commands.list.query()).toEqual([])
    const { definition } = viewers[4]
    expect(definition).toEqual({ directory, projectId: 'site', fileId: 'tasks', commandId: 'shell' })
    const { id } = await api.definitions.launch.mutate({ definition, revision, inputs: { code: '007' } })
    expect(decode(await output(api, id))).toBe('007')
  }))
