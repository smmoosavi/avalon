import { expect, test } from 'bun:test'
import { stripTerminalSequences, visibleWidth } from '@earendil-works/pi-tui'
import { discoverConfiguration, selectConfigurationDirectory } from '../server/configuration/discovery'
import type { CommandInfo } from '../server/commands/manager'
import type { Client } from './client'
import { dashboard } from './dashboard'
import { indexRuns } from './runs'
import { groupedCommands } from './groups'

async function fixture() {
  const result = await discoverConfiguration(selectConfigurationDirectory('fixtures/main'))
  if (!result.ok) throw new Error(JSON.stringify(result.errors))
  return { ...result.value, revision: 'test' }
}

test('Pi dashboard fits the viewport and keeps the selected command through zoom and resize', async () => {
  const size = { columns: 100, rows: 24 }
  const app = dashboard({} as Client, await fixture(), [], size, () => {}, () => {})
  const screen = () => app.render(size.columns).map(stripTerminalSequences).join('\n')
  try {
    expect(screen()).toContain('Greeting layouts')
    expect(screen()).toContain('▾ Vertical stack')
    expect(screen()).toContain('▸ Horizontal stack')
    expect(screen()).toContain('▸ 2×2 grid')
    expect(app.render(size.columns).every(line => visibleWidth(line) <= size.columns)).toBe(true)
    app.handleInput('/')
    app.handleInput('\x1b[200~heartbeat\x1b[201~')
    expect(screen()).toContain('1 matches')
    app.handleInput('\r')
    app.handleInput('z')
    expect(screen()).toContain('tools / Live heartbeat')
    expect(screen()).not.toContain('Commands ·')
    size.columns = 35
    expect(screen()).toContain('Resize')
    size.columns = 80
    app.handleInput('z')
    expect(screen()).toContain('Commands · 8')
    expect(screen()).toContain('tools / Live heartbeat')
  } finally { app.dispose() }
})

test('replayed output clamps at the oldest line and releases subscriptions on detach', async () => {
  const snapshot = await fixture()
  const { entries } = groupedCommands(snapshot)
  const definition = entries.find(entry => entry.label === 'Live heartbeat')!.definition
  const run = { definition, id: 'one', status: 'exited', exitCode: 0, startedAt: new Date().toISOString() } as CommandInfo
  let append!: (text: string) => void
  let subscriptions = 0
  const api = { commands: { list: { query: async () => [run] },
    output: { subscribe(_: unknown, listener: { onData: (event: unknown) => void }) {
      subscriptions++
      append = text => listener.onData({ data: { type: 'output', data: Buffer.from(text).toString('base64') } })
      const lines = Array.from({ length: 60 }, (_, i) => 'row-' + (i + 1)).join('\r\n')
      append(lines)
      return { unsubscribe() { subscriptions-- } }
    } } } } as unknown as Client
  const app = dashboard(api, snapshot, [run], { rows: 20, columns: 90 }, () => {}, () => {})
  const screen = () => app.render(90).map(stripTerminalSequences).join('\n')
  try {
    app.handleInput('a')
    expect(screen()).toContain('All Runs')
    for (let i = 0; i < 50 && !screen().includes('row-60'); i++) await Bun.sleep(10)
    expect(screen()).toContain('row-60')
    for (let i = 0; i < 8; i++) app.handleInput('\x1b[5~')
    expect(screen()).toContain('row-1 ')
    expect(screen()).toContain('46 lines')
    append('\r\nrow-61')
    for (let i = 0; i < 50 && !screen().includes('47 lines'); i++) await Bun.sleep(10)
    expect(screen()).toContain('47 lines')
    expect(screen()).toContain('row-1 ')
    app.handleInput('\x1b[F')
    expect(screen()).toContain('row-61')
    expect(subscriptions).toBe(1)
  } finally { app.dispose() }
  expect(subscriptions).toBe(0)
})

test('extended keyboard sequences produce ordinary PTY bytes and paste does not trigger actions', async () => {
  const { readKey } = await import('./keys')
  expect(readKey('\x1b[99;5u').bytes).toBe('\x03')
  expect(readKey('\x1b[98;3u').bytes).toBe('\x1bb')
  expect(readKey('\x1b[32;5u').bytes).toBe('\x00')
  expect(readKey('\x1b[13u').bytes).toBe('\r')
  expect(readKey('\x1b[200~q\n\x1b[201~')).toEqual({ key: undefined, bytes: 'q\n', text: 'q' })
})

test('layout arrows focus individual repeated viewers and remember each tab', async () => {
  const size = { columns: 190, rows: 48 }
  const app = dashboard({} as Client, await fixture(), [], size, () => {}, () => {})
  const move = (key: string) => {
    app.handleInput(key)
    const lines = app.render(size.columns).map(stripTerminalSequences)
    return lines.findIndex(line => line.startsWith('│ ›'))
  }
  try {
    const sidebar = () => app.render(size.columns).map(line => stripTerminalSequences(line).slice(0, 41)).join('\n')
    expect(move('l')).toBe(3)
    expect(sidebar()).toContain('Layouts · 2')
    expect(sidebar()).toContain('▾ Greetings')
    expect(sidebar()).toContain('▸ Project status')
    expect(move('\x1b[B')).toBe(7) // Long greeting
    expect(move('\x1b[B')).toBe(8) // Check demo code
    expect(app.render(size.columns)[0]).toContain('Check demo code')
    expect(move('t')).toBe(8)
    expect(move('t')).toBe(9) // grid, upper left
    expect(move('\x1b[C')).toBe(10)
    expect(move('\x1b[B')).toBe(12) // lower right, same command as upper left
    expect(app.render(size.columns)[12]).toContain('[2,2] local / hello')
    expect(move('\x1b[C')).toBe(12)
    move('c')
    expect(move('l')).toBe(12)
    expect(move('\x1b[D')).toBe(11)
    expect(move('\x1b[A')).toBe(9)
    expect(move('\x1b[A')).toBe(3)
    expect(move('t')).toBe(8) // previous selection on Vertical stack
    move(']')
    expect(sidebar()).toContain('▸ Greetings')
    expect(sidebar()).toContain('▾ Project status')
    expect(sidebar()).not.toContain('Vertical stack')
    for (const label of ['Show status', 'Live heartbeat', 'Check sudo access', 'Check root access']) {
      expect(app.render(size.columns)[0]).toContain(label)
      move('\x1b[C')
    }
    expect(app.render(size.columns)[0]).toContain('Check root access')
    move('\x1b[D')
    expect(app.render(size.columns)[0]).toContain('Check sudo access')
  } finally { app.dispose() }
})

test('layout command prompts discard cancelled answers and submit masked codes with leading zeros', async () => {
  const launches: unknown[] = []
  const api = {
    definitions: { launch: { mutate: async (request: unknown) => { launches.push(request) } } },
    commands: { list: { query: async () => [] } },
  } as unknown as Client
  const app = dashboard(api, await fixture(), [], { columns: 190, rows: 48 }, () => {}, () => {})
  const screen = () => app.render(190).map(stripTerminalSequences).join('\n')
  const type = (text: string) => { for (const key of text) app.handleInput(key) }
  try {
    app.handleInput('\x1b[B')
    app.handleInput('\x1b[B')
    expect(screen()).toContain('r run with inputs')
    type('rold\r987654')
    expect(screen()).toContain('2/2  Demo code')
    expect(screen()).toContain('••••••')
    expect(screen()).not.toContain('987654')
    type('\x1br')
    expect(launches).toHaveLength(0)
    expect(screen()).toContain('1/2  Demo account')
    expect(screen()).not.toContain('old')
    type('demo\r001235\x7f4\r')
    expect(launches).toHaveLength(1)
    expect(launches[0]).toMatchObject({ inputs: { account: 'demo', code: '001234' } })
  } finally { app.dispose() }
})

test('reload preserves a repeated viewer, rejects invalid edits and launches with the new revision', async () => {
  const snapshot = await fixture()
  const next = structuredClone(snapshot)
  next.revision = 'updated'
  next.projects.reverse()
  const hello = groupedCommands(next).entries.find(entry =>
    entry.definition.projectId === 'local' && entry.definition.commandId === 'hello')!
  hello.command.title = 'Updated greeting'
  const launches: unknown[] = []
  let valid = false
  const api = {
    definitions: {
      reload: { mutate: async () => valid ? { ok: true } : { ok: false, errors: [{ message: 'Invalid layout' }] } },
      list: { query: async () => next },
      launch: { mutate: async (request: unknown) => { launches.push(request) } },
    },
    commands: { list: { query: async () => [] } },
  } as unknown as Client
  const app = dashboard(api, snapshot, [], { columns: 190, rows: 48 }, () => {}, () => {})
  const lines = () => app.render(190).map(stripTerminalSequences)
  try {
    for (const key of ['t', 't', '\x1b[C', '\x1b[B', 'R']) app.handleInput(key)
    await Bun.sleep(0)
    expect(lines().at(-1)).toContain('Reload failed: Invalid layout')
    expect(lines()[12]).toContain('│ ›')
    expect(lines()[0]).toContain('local / hello')
    valid = true
    app.handleInput('\x1b[114;2u')
    await Bun.sleep(0)
    expect(lines().at(-1)).toContain('Configuration reloaded')
    expect(lines().find(line => line.startsWith('│ ›'))).toContain('[2,2]')
    expect(lines()[0]).toContain('local / Updated greeting')
    app.handleInput('r')
    expect(launches[0]).toMatchObject({ definition: hello.definition, revision: 'updated' })
  } finally { app.dispose() }
})

test('All Runs prioritizes running commands without changing history or run numbers', async () => {
  const model = groupedCommands(await fixture())
  const list = ['running', 'exited', 'running', 'failed'].map((status, i) => ({
    id: String(i), status, definition: model.entries[i % 2].definition,
  } as CommandInfo))
  const runs = indexRuns(model, list)
  expect(runs.runningFirst.map(run => run.id)).toEqual(['2', '0', '3', '1'])
  list[2].status = 'exited'
  const next = indexRuns(model, list, runs)
  expect(next.runningFirst.map(run => run.id)).toEqual(['0', '3', '2', '1'])
  expect(next.byCommand[0].map(run => [run.id, run.number])).toEqual([['2', 2], ['0', 1]])
})
