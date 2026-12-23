import { useState, type ReactNode } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, waitFor, within } from 'storybook/test'
import type { DiscoveredFile, DefinitionIdentity } from '../shared/command-configuration'
import { validateCommandFile } from '../shared/command-configuration/validation'
import type { CommandEventPayload } from '../server/commands/output-store'
import { AccessControl } from './AccessControl'
import { ApiProvider, type Api, type Run } from './ApiProvider'
import { AppThemeProvider } from './AppThemeProvider'
import App from './App'
import type { Snapshot } from './dashboard/model'

type Scenario = 'development' | 'release' | 'empty' | 'broken' | 'locked'
const directory = '/workspace/atlas'

function file(id: string, title: string, commands: object, layout?: object): DiscoveredFile {
  const filename = id + '.commands.toml'
  const result = validateCommandFile({ version: 1, id, title, commands, ...(layout && { layout }) }, filename)
  if (!result.ok) throw new Error(JSON.stringify(result.errors))
  return { filename, document: result.value, paths: { cwd: directory, commands: {} } }
}

function viewer(commandId: string, fileId?: string, projectId?: string, id = commandId) {
  return { type: 'viewer', kind: 'command', id,
    options: { commandId, ...(fileId && { fileId }), ...(projectId && { projectId }) } }
}

function workspace(scenario: Scenario, revision: string): Snapshot {
  const services = file('services', 'Local services', {
    api: { title: 'Gateway API', cwd: 'packages/api', env: { PORT: '4100' }, run: { shell: 'bun run dev' } },
    web: { title: 'Storefront preview', run: { executable: 'pnpm', args: ['dev'] } },
    tests: { title: 'Checkout integration tests', run: { shell: 'bun test checkout' } },
  }, {
    height: '68%', root: { type: 'grid', id: 'local', options: { columns: ['1fr', '1fr'], rows: ['55%', '1fr'], gap: 8 },
      items: [
        { column: 1, row: 1, content: viewer('api') },
        { column: 2, row: 1, content: viewer('web') },
        { column: 1, row: 2, columnSpan: 2, content: {
          type: 'tabs', id: 'checks', options: { orientation: 'horizontal', label: 'Checks' },
          items: [
            { id: 'suite', label: 'Integration', content: viewer('tests') },
            { id: 'logs', label: 'Gateway logs', content: viewer('api', undefined, undefined, 'mirror') },
            { id: 'deploy', label: 'Publish', content: viewer('publish', 'automation', 'platform') },
          ],
        } },
      ] },
  })
  const automation = file('automation', 'Release tools', {
    publish: { title: 'Publish signed storefront assets to the staging registry',
      inputs: { version: { label: 'Release version' }, key: { label: 'Signing passphrase', secret: true } },
      env: { SIGNING_KEY: { input: 'key' } }, run: { script: 'scripts/publish.sh', interpreter: 'bash', args: [{ input: 'version' }] } },
    journal: { title: 'Gateway journal (sudo)', sudo: true, run: { executable: 'journalctl', args: ['-fu', 'gateway'] } },
    firewall: { title: 'Firewall audit (Polkit)', root: true, run: { executable: 'nft', args: ['list', 'ruleset'] } },
  })
  const release = file('release', 'Release operations', {}, {
    height: '640px', root: { type: 'stack', id: 'pipeline', options: { direction: 'vertical' }, items: [
        { size: '300px', content: { type: 'tabs', id: 'channels', options: { orientation: 'vertical', label: 'Delivery' },
          items: [
            { id: 'stage', label: 'Staging', content: viewer('publish', 'automation') },
            { id: 'archive', label: 'Archive', content: viewer('archive', 'automation') },
          ] } },
        { size: '1fr', content: { type: 'stack', id: 'audit', options: { direction: 'horizontal' },
          wrap: [{ type: 'panel' }, { type: 'withTitle', options: { title: 'Host diagnostics' } }],
          items: [{ size: '50%', content: viewer('journal', 'automation') },
            { size: '1fr', content: viewer('firewall', 'automation') }] } },
      ] },
  })
  const platform = { id: 'platform', directory: '/workspace/platform', files: [automation, release] }
  return { directory, revision, projects: scenario === 'empty' ? [] : scenario === 'release' ? [platform] :
    [{ id: 'storefront', directory, files: [services] }, platform] }
}

type Observer = Parameters<Api['commands']['output']['subscribe']>[1]
type Event = Parameters<Observer['onData']>[0]

// One in-memory server per mount. Only user actions advance the stream.
function createWorkspace(scenario: Scenario): Api {
  let revision = 1
  const revisionId = () => `00000000-0000-4000-8000-${String(revision).padStart(12, '0')}` as const
  let runs: Run[] = []
  const streams = new Map<string, { events: Event[]; listeners: Set<Observer> }>()
  function send(id: string, payload: CommandEventPayload) {
    const { events, listeners } = streams.get(id)!
    const sequence = events.length + 1
    const event = { id: String(sequence), data: { ...payload, sequence, timestamp: runs.find(run => run.id === id)!.startedAt! } }
    events.push(event)
    listeners.forEach(listener => listener.onData(event))
  }
  function print(id: string, text: string) {
    const data = btoa(String.fromCharCode(...new TextEncoder().encode(text)))
    send(id, { type: 'output', data, encoding: 'base64' })
  }
  function finish(id: string, exitCode: number, signal: string | null = null) {
    runs = runs.map(run => run.id === id ? { ...run, status: 'exited', exitCode, signal } : run)
    send(id, { type: 'exit', exitCode, signal })
  }
  function start(definition: DefinitionIdentity, output: string, code?: number) {
    const id = 'atlas-' + (runs.length + 1)
    const startedAt = new Date(Date.UTC(2026, 8, 21, 10, runs.length * 3)).toISOString()
    runs = [...runs, { id, startedAt, definition, status: 'running', signal: null, error: null, exitCode: null }]
    streams.set(id, { events: [], listeners: new Set() })
    print(id, output)
    if (code !== undefined) finish(id, code)
    return { id }
  }
  const service = (commandId: string) => ({ directory, projectId: 'storefront', fileId: 'services', commandId })
  const tool = (commandId: string) => ({ directory, projectId: 'platform', fileId: 'automation', commandId })
  if (scenario === 'development') {
    start(service('api'), 'Port 4100 already in use.\n', 1)
    start(service('web'), '$ pnpm dev\n\n\x1b[92mVITE v8.1.0\x1b[0m  ready in 238 ms\n\n  Local:   http://localhost:5173/\n  Network: use --host to expose\n')
    start(service('tests'), '$ bun test checkout\n\x1b[92mPASS\x1b[0m  checkout/cart.test.ts (12 tests)\n\x1b[91mFAIL\x1b[0m  checkout/shipping.test.ts:87\nExpected delivery method “express”, received “standard”\n    at /workspace/atlas/packages/checkout/integration/fixtures/delivery/international/express-shipping-with-multiple-warehouses.test.ts:87:12\n', 1)
    start(service('api'), '$ bun run dev\n\x1b[96mINFO\x1b[0m  Listening on :4100\n' + Array.from({ length: 28 }, (_, i) =>
      `10:09:${10 + i}  GET /v1/orders/${4210 + i}  \x1b[92m200\x1b[0m  ${8 + i % 7}ms\n`).join(''))
  }
  if (scenario === 'development' || scenario === 'release') {
    start(tool('journal'), 'gateway[2410]: Loaded 18 routes\ngateway[2410]: Health check passed\n')
    start(tool('firewall'), 'table inet filter {\n  chain input { policy drop; }\n}\n', 0)
  }
  return {
    definitions: {
      async list() {
        if (scenario === 'broken' && revision === 1) throw new Error('platform/release.commands.toml:18:9 — layout.root.items.1.size — Expected px, % or fr.')
        return workspace(scenario, revisionId())
      },
      async reload() { revision++; return { ok: true, revision: revisionId() } },
      async launch({ definition }) {
        return start(definition, definition.commandId === 'publish' ? 'Signing assets…\nUploading bundle to staging\n' :
          `Starting ${definition.commandId}…\nConnected to the local workspace.\n`)
      },
    },
    commands: {
      async list() { return runs },
      async stop({ id }) {
        print(id, 'Shutdown requested.\n')
        finish(id, 143, 'SIGTERM')
        return { ok: true }
      },
      output: {
        subscribe({ id, afterSequence }, listener) {
          const stream = streams.get(id)!
          stream.listeners.add(listener)
          stream.events.slice(afterSequence).forEach(event => listener.onData(event))
          return { unsubscribe: () => stream.listeners.delete(listener) }
        },
      },
    },
  }
}

// Keep api.ts (session storage, real transport) out of the story import graph.
function MockAppProviders({ scenario, children, storageKey = null }: {
  scenario: Scenario; children: ReactNode; storageKey?: string | null
}) {
  const [api] = useState(() => createWorkspace(scenario))
  return <AppThemeProvider storageKey={storageKey}>
    <AccessControl initial={scenario === 'locked' ? 'missing' : 'present'}>
      <ApiProvider api={api}>{children}</ApiProvider>
    </AccessControl>
  </AppThemeProvider>
}

function show(scenario: Scenario) {
  return () => <MockAppProviders key={scenario} scenario={scenario}><App /></MockAppProviders>
}

export default { title: 'App/Workspace', parameters: { layout: 'fullscreen', appTheme: true } } satisfies Meta

export const Development: StoryObj = { render: show('development') }
export const Release: StoryObj = { render: show('release') }
export const Empty: StoryObj = { render: show('empty') }
export const ConfigurationError: StoryObj = { render: show('broken') }
export const Disconnected: StoryObj = { render: show('locked') }

export const Rehearsal: StoryObj = {
  render: show('release'),
  play: async ({ canvas, canvasElement, userEvent }) => {
    const page = within(canvasElement.ownerDocument.body)
    const panel = within(await canvas.findByRole('group', { name: 'Command platform/automation/publish' }))
    const run = () => userEvent.click(panel.getByRole('button', { name: 'Run' }))
    await run()
    const prompt = within(await page.findByRole('dialog'))
    await userEvent.type(prompt.getByRole('textbox'), '2.8.1')
    const secret = prompt.getByLabelText(/Signing passphrase/)
    await expect(secret).toHaveAttribute('type', 'password')
    await userEvent.type(secret, 'sample')
    await userEvent.click(prompt.getByRole('button', { name: 'Run' }))
    await panel.findByText(/Signing assets/)
    await userEvent.click(panel.getByRole('button', { name: 'Stop' }))
    await panel.findByText(/Shutdown requested/)
    await userEvent.click(canvas.getByRole('button', { name: 'Reload' }))
    await userEvent.click(panel.getByRole('button', { name: 'History' }))
    await expect(await page.findByRole('region', { name: 'Run 1 output' })).toHaveTextContent('Shutdown requested')
    await userEvent.keyboard('{Escape}')
    await page.findByRole('main')
    await run()
    await expect(await page.findByRole('textbox')).toHaveValue('')
    await expect(page.getByLabelText(/Signing passphrase/)).toHaveValue('')
    await userEvent.keyboard('{Escape}')
  },
}

export const CompactControls: StoryObj = {
  render: () => <div style={{ maxWidth: 390 }}><MockAppProviders scenario="development"><App /></MockAppProviders></div>,
  play: async ({ canvas, userEvent, canvasElement }) => {
    const group = await canvas.findByRole('group', { name: 'Command storefront/services/api' })
    const panel = within(group)
    const run = panel.getByRole('button', { name: 'Run' })
    const stop = panel.getByRole('button', { name: 'Stop' })
    const output = await panel.findByRole('region')
    await expect(run.getBoundingClientRect().top).toBe(stop.getBoundingClientRect().top)
    await expect(group.scrollWidth).toBe(group.clientWidth)
    await expect(output.scrollWidth).toBe(output.clientWidth)
    await expect(output.scrollHeight).toBeGreaterThan(output.clientHeight)

    const commands = canvas.getByRole('button', { name: 'Commands' })
    commands.focus()
    await userEvent.keyboard('{Enter}')
    const page = within(canvasElement.ownerDocument.body)
    const dialog = within(await page.findByRole('dialog', { name: 'All commands' }))
    const tabs = dialog.getAllByRole('tab')
    tabs[0].focus()
    await userEvent.keyboard('{ArrowDown}{Enter}')
    await expect(tabs[1]).toHaveFocus()
    await expect(tabs[1]).toHaveAttribute('aria-selected', 'true')
    await expect(getComputedStyle(tabs[1]).outlineStyle).toBe('solid')
    await userEvent.keyboard('{Escape}')
    await page.findByRole('main')
    await expect(commands).toHaveFocus()
  },
}

export const CommandStates: StoryObj = {
  render: show('development'),
  play: async ({ canvas, canvasElement, userEvent }) => {
    await canvas.findByRole('heading', { name: 'Local services' })
    await userEvent.click(canvas.getByRole('button', { name: 'Commands' }))
    const page = within(canvasElement.ownerDocument.body)
    const list = within(await page.findByRole('dialog', { name: 'All commands' }))
    const command = (name: RegExp) => list.getByRole('tab', { name })
    await waitFor(() => expect(command(/Gateway API.*Running/)).toBeVisible())
    await expect(command(/Publish signed.*Not run/)).toBeInTheDocument()
    await expect(command(/Firewall audit.*Success/)).toBeInTheDocument()
    const tests = command(/Checkout integration tests.*Failed/)
    await userEvent.click(tests)
    await userEvent.click(list.getByRole('button', { name: 'Run' }))
    await expect(await list.findByRole('tab', { name: /Checkout integration tests.*Running/ })).toBe(tests)
    await expect(tests).toHaveAttribute('aria-selected', 'true')
    await userEvent.keyboard('{Escape}')
  },
}

const testKey = 'storybook-workspace-theme'
const query = '(prefers-color-scheme: dark)'

function ThemeExample() {
  const [mount, remount] = useState(0)
  return <>
    <button onClick={() => remount(mount + 1)}>Remount app</button>
    <MockAppProviders key={mount} scenario="empty" storageKey={testKey}><App /></MockAppProviders>
  </>
}

export const ThemeModes: StoryObj = {
  render: () => <ThemeExample />,
  beforeEach: () => {
    const saved = localStorage.getItem(testKey)
    localStorage.setItem(testKey, 'invalid')
    const original = window.matchMedia
    const media = window.matchMedia('not all')
    Object.defineProperty(media, 'matches', { value: true, writable: true })
    window.matchMedia = value => value === query ? media : original.call(window, value)
    return () => {
      window.matchMedia = original
      if (saved === null) localStorage.removeItem(testKey)
      else localStorage.setItem(testKey, saved)
    }
  },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const doc = canvasElement.ownerDocument
    const media = window.matchMedia(query)
    function systemDark(matches: boolean) {
      Object.assign(media, { matches })
      media.dispatchEvent(new MediaQueryListEvent('change', { matches }))
    }
    const scheme = (value: string) => waitFor(() =>
      expect(getComputedStyle(doc.documentElement).colorScheme).toBe(value))
    const button = (mode: string) => canvas.findByRole('button', { name: 'Theme: ' + mode })

    await button('Auto')
    await scheme('dark')
    systemDark(false)
    await scheme('light')
    await userEvent.click(await button('Auto'))
    await button('Light')
    await expect(localStorage.getItem(testKey)).toBe('light')
    systemDark(true)
    await scheme('light')
    await userEvent.keyboard('{Enter}')
    await button('Dark')
    await expect(localStorage.getItem(testKey)).toBe('dark')
    systemDark(false)
    await scheme('dark')
    await userEvent.click(canvas.getByRole('button', { name: 'Remount app' }))
    await button('Dark')
    await scheme('dark')
    await userEvent.click(await button('Dark'))
    await button('Auto')
    await expect(localStorage.getItem(testKey)).toBe('auto')
    await scheme('light')
    systemDark(true)
    await scheme('dark')
  },
}

export const DarkWorkspace: StoryObj = {
  render: show('development'),
  play: async ({ canvas, userEvent }) => {
    const logs = await canvas.findByRole('tab', { name: 'Gateway logs' })
    await userEvent.click(logs)
    const panel = canvas.getByRole('tabpanel', { name: 'Gateway logs' })
    const output = await within(panel).findByRole('region')
    await waitFor(() => expect(output).toHaveTextContent('Listening on :4100'))

    const theme = canvas.getByRole('button', { name: 'Theme: Auto' })
    const width = theme.getBoundingClientRect().width
    await userEvent.click(theme)
    const lightSurface = getComputedStyle(logs).backgroundColor
    const lightTerminal = getComputedStyle(output).backgroundColor
    await userEvent.keyboard('{Enter}')
    await expect(theme).toHaveAccessibleName('Theme: Dark')
    await expect(theme).toHaveFocus()
    await expect(theme.getBoundingClientRect().width).toBe(width)
    await expect(logs).toHaveAttribute('aria-selected', 'true')
    await expect(getComputedStyle(logs).backgroundColor).not.toBe(lightSurface)
    await expect(getComputedStyle(output).backgroundColor).not.toBe(lightTerminal)
    await expect(output).toBeVisible()
    await expect(output).toHaveTextContent('Listening on :4100')
  },
}
