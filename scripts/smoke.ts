import { smokeTui } from './smoke-tui'
import { buildVersion } from './version'
import { createTRPCClient, httpBatchLink, httpSubscriptionLink, splitLink } from '@trpc/client'
import { EventSource } from 'eventsource'
import { spawnSync } from 'node:child_process'
import { copyFile, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { AppRouter } from '../src/server/router'

const directory = await mkdtemp(join(tmpdir(), 'avalon-smoke-'))
let server: ReturnType<typeof Bun.spawn> | undefined
let timeout: ReturnType<typeof setTimeout> | undefined
try {
  const artifact = join(directory, 'avalon')
  await copyFile(join(import.meta.dir, '..', 'avalon'), artifact)
  await smokeTui(artifact, directory)
  for (const args of [['--hel'], ['--port'], ['--port', 'invalid'], ['--config-dir'], ['--config-dir=']]) {
    const result = spawnSync(artifact, args, {
      cwd: directory, encoding: 'utf8', timeout: 3000,
    })
    if (result.error || result.status !== 1 || result.stdout !== '' ||
        !result.stderr.startsWith('Error: ') ||
        !result.stderr.includes("Run 'avalon --help' for usage.") ||
        result.stderr.trim().split('\n').length !== 2) {
      throw new Error(`Expected a concise CLI error for ${args.join(' ')}`)
    }
  }
  const xdg = join(directory, 'xdg')
  await mkdir(join(xdg, 'avalon'), { recursive: true })
  await writeFile(join(xdg, 'avalon/config.toml'), 'version = "invalid"')
  const selected = join(directory, 'selected')
  await mkdir(selected)
  const help = spawnSync(artifact, ['--help'], {
    cwd: directory, encoding: 'utf8', env: { ...process.env, XDG_CONFIG_HOME: xdg, PORT: 'invalid' }, timeout: 3000,
  })
  if (help.status !== 0 || !help.stdout.startsWith('Usage: avalon [options]') ||
      !help.stdout.includes('--config-dir') || !help.stdout.includes('--version') || help.stderr) throw new Error('CLI help failed')
  const reported = spawnSync(artifact, ['--version', '--config-dir', 'missing'], {
    cwd: directory, encoding: 'utf8', env: { ...process.env, XDG_CONFIG_HOME: xdg, PORT: 'invalid' }, timeout: 3000,
  })
  if (reported.status !== 0 || reported.stdout !== buildVersion() + '\n' || reported.stderr) throw new Error('CLI version failed')
  for (const args of [[], ['--config-dir', 'missing'], ['--config-dir', join(xdg, 'avalon/config.toml')]]) {
    const result = spawnSync(artifact, ['--port', '0', ...args], {
      cwd: directory, encoding: 'utf8', env: { ...process.env, XDG_CONFIG_HOME: xdg }, timeout: 3000,
    })
    if (result.error || result.status !== 1 || result.stdout || !result.stderr.startsWith('Error: ') ||
        !result.stderr.includes(args.length ? args[1]! : 'config.toml')) throw new Error('Startup configuration selection failed')
  }
  await mkdir(join(selected, 'projects/smoke'), { recursive: true })
  await writeFile(join(selected, 'projects/smoke/commands.toml'), `version = 1
id = "smoke"
commands.never.run.shell = "touch discovery-executed"

[layout]
height = "350px"
root = { ref = "output" }

[layout.fragments.output]
type = "viewer"
kind = "command"
options.commandId = "never"
`)
  const child = Bun.spawn([artifact, '--port', '0', '--config-dir', './selected'], {
    cwd: directory,
    env: { ...process.env, PORT: 'invalid-to-check-cli-precedence', XDG_CONFIG_HOME: xdg },
    stdout: 'pipe', stderr: 'inherit',
  })
  server = child
  const run = async () => {
    const reader = child.stdout.getReader()
    let output = ''
    let launch: RegExpMatchArray | null = null
    try {
      while (!launch) {
        const chunk = await reader.read()
        if (chunk.done) throw new Error('Server exited before startup')
        output += new TextDecoder().decode(chunk.value)
        launch = output.match(/^Avalon: (http:\/\/127\.0\.0\.1:\d+\/)#token=([a-f0-9]{64})(?:\r?\n)/)
      }
    } finally {
      reader.releaseLock()
    }
    if (await Bun.file(join(directory, 'discovery-executed')).exists() ||
        await Bun.file(join(selected, 'projects/smoke/discovery-executed')).exists()) throw new Error('Discovery executed a command')
    const url = launch[1]!
    const token = launch[2]!
    const page = await fetch(url)
    const html = await page.text()
    if (!page.ok || !html.includes('<title>Avalon</title>')) throw new Error('Frontend was not embedded')
    const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^" ]+)"/g)].map((match) => match[1]!)
    if (!assets.some((path) => path.endsWith('.js'))) throw new Error('Missing JavaScript asset')
    for (const path of assets) {
      const response = await fetch(new URL(path, url))
      if (!response.ok || !(await response.arrayBuffer()).byteLength) throw new Error(`Missing embedded asset ${path}`)
    }
    const unauthenticated = await fetch(`${url}api/trpc/status`)
    if (unauthenticated.status !== 401) throw new Error('API must require authentication')
    const wrongToken = await fetch(`${url}api/trpc/status`, { headers: { Authorization: 'Bearer invalid' } })
    if (wrongToken.status !== 401) throw new Error('API accepted an invalid token')
    const headers = { Authorization: `Bearer ${token}` }
    const api = createTRPCClient<AppRouter>({ links: [splitLink({
      condition: (operation) => operation.type === 'subscription',
      true: httpSubscriptionLink({
        url: `${url}api/trpc`, EventSource,
        eventSourceOptions: { fetch: (url, init) => fetch(url, { ...init, headers: { ...init.headers, ...headers } }) },
      }),
      false: httpBatchLink({ url: `${url}api/trpc`, headers }),
    })] })
    const layout = (await api.definitions.list.query()).projects[0]?.files[0]?.document.layout
    if (layout?.type !== 'viewer' || layout.id !== 'output' || layout.height !== '350px' ||
        'root' in layout || 'fragments' in layout) throw new Error('Packaged layout resolution failed')
    const status = await api.status.query()
    if (status.name !== 'Avalon' || status.runtime !== 'Bun') throw new Error('Status query failed')
    if ((await api.echo.mutate({ message: '  packaged app  ' })).message !== 'packaged app') throw new Error('Echo mutation failed')
    if ((await fetch(`${url}api/missing`, { headers })).status !== 404) throw new Error('Unknown API route should return 404')
    const command = await api.commands.start.mutate({
      executable: process.execPath, args: ['--eval', 'process.stdout.write("packaged command")'],
    })
    const commandOutput = await new Promise<string>((resolve, reject) => {
      const chunks: Buffer[] = []
      let exited = false
      api.commands.output.subscribe(command, {
        onData({ data }) {
          if (data.type === 'output') chunks.push(Buffer.from(data.data, 'base64'))
          else exited = true
        },
        onComplete() {
          if (!exited) reject(new Error('Missing command exit event'))
          else resolve(Buffer.concat(chunks).toString())
        },
        onError: reject,
      })
    })
    if (commandOutput !== 'packaged command') throw new Error('Packaged command output replay failed')
    if (!(await api.commands.list.query()).some(({ id }) => id === command.id)) throw new Error('Finished command missing')
    console.log('Smoke check passed: standalone artifact runs the TUI and serves HTML, frontend assets, authenticated tRPC, and command output over SSE from a temporary directory.')
  }
  await Promise.race([
    run(),
    new Promise<never>((_, reject) => {
      timeout = setTimeout(() => reject(new Error('Smoke check timed out')), 15_000)
    }),
  ])
} finally {
  clearTimeout(timeout)
  server?.kill()
  if (server) await server.exited
  await rm(directory, { recursive: true, force: true })
}
