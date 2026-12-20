import { useEffect } from 'react'
import { useQueryClient, type QueryClient } from '@tanstack/react-query'
import { AccessControl } from './AccessControl'
import { ApiProvider, type Api, type Run } from './ApiProvider'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, waitFor, within } from 'storybook/test'
import type { DiscoveredFile } from '../shared/command-configuration'
import { defer } from '../shared/defer'
import { JsonViewer } from '../shared/json-viewer'
import { AppThemeProvider } from './AppThemeProvider'
import App from './App'
import { DashboardDataProvider, useDashboardData } from './dashboard/DashboardData'
import { InvalidTokenError } from './response'
import type { Snapshot, dashboardModel } from './dashboard/model'

const second = '00000000-0000-4000-8000-000000000002'
const command = { title: 'Build', run: { shell: 'make' } }
const viewer = (id: string, commandId: string) => ({
  type: 'viewer' as const, kind: 'command' as const, id,
  options: { projectId: 'services', fileId: 'tools', commandId },
})

function file(document: Omit<DiscoveredFile['document'], 'version' | 'title'> & { title?: string }): DiscoveredFile {
  return {
    filename: document.id + '.commands.toml',
    document: { version: 1, title: document.id, ...document },
    paths: { cwd: '/work', commands: {} },
  }
}

function snapshot(revision: string): Snapshot {
  return {
    directory: '/config', revision,
    projects: [
      { id: 'web', directory: '/web', files: [
        file({ id: 'overview', title: 'Web overview', commands: {}, layout: {
          type: 'stack', id: 'stack', options: { direction: 'vertical', gap: 8 },
          items: [
            { size: '1fr', content: viewer('missing', 'test') },
            { size: '1fr', content: viewer('working', 'build') },
          ],
        } }),
        file({ id: 'build', commands: {}, layout: viewer('again', 'build') }),
      ] },
      { id: 'services', directory: '/services', files: [
        file({ id: 'tools', commands: revision === 'first' ? { build: command } : { build: command, test: command } }),
      ] },
      { id: 'admin', directory: '/admin', files: [
        file({ id: 'panel', commands: {}, layout: viewer('other', 'build') }),
      ] },
    ],
  }
}

type Definitions = Api['definitions']
const definitions = {
  list: fn<Definitions['list']>(),
  reload: fn<Definitions['reload']>(),
  launch: fn<Definitions['launch']>(),
}

type Subscribe = Api['commands']['output']['subscribe']
type Observer = Parameters<Subscribe>[1]
type Event = Parameters<Observer['onData']>[0]
const observers = new Map<string, Observer>()
const history = new Map<string, Event[]>()
let runs: Run[] = []
const commands = {
  list: fn<Api['commands']['list']>(),
  stop: fn<Api['commands']['stop']>(),
  output: { subscribe: fn<Subscribe>() },
}

function emit(id: string, value: string | number) {
  const events = history.get(id) ?? []
  const sequence = events.length + 1
  const base = { sequence, timestamp: '' }
  const event: Event = { id: String(sequence), data: typeof value === 'string'
    ? { ...base, type: 'output', data: btoa(value), encoding: 'base64' }
    : { ...base, type: 'exit', exitCode: value, signal: null } }
  events.push(event)
  history.set(id, events)
  if (typeof value === 'number') {
    runs = runs.map(run => run.id === id ? { ...run, status: 'exited', exitCode: value } : run)
  }
  observers.get(id)?.onData(event)
}

const target = { directory: '/config', projectId: 'services', fileId: 'tools', commandId: 'build' }
function running(id: string, definition = target): Run {
  return { id, definition, status: 'running', signal: null, exitCode: null, error: null }
}

function ModelInspector() {
  const { model, reload, error } = useDashboardData()
  return <>
    <button onClick={() => reload()}>Reload</button>
    {error && <div role="alert">{error.message}</div>}
    {model && <JsonViewer value={model} />}
  </>
}

let storyClient: QueryClient | undefined
function CacheProbe() {
  const client = useQueryClient()
  useEffect(() => {
    storyClient = client
    return () => { storyClient = undefined }
  }, [client])
  return null
}

function Example({ hasToken = true, inspect = false }: { hasToken?: boolean; inspect?: boolean }) {
  return <AppThemeProvider storageKey={null}>
    <AccessControl initial={hasToken ? 'present' : 'missing'}>
      <ApiProvider api={{ definitions, commands }}>
        <CacheProbe />
        {inspect ? <DashboardDataProvider><ModelInspector /></DashboardDataProvider> : <App />}
      </ApiProvider>
    </AccessControl>
  </AppThemeProvider>
}

function read(viewer: HTMLElement): ReturnType<typeof dashboardModel> {
  return JSON.parse(viewer.querySelector('code')!.textContent!)
}

export default {
  title: 'App/Dashboard',
  parameters: { layout: 'fullscreen', appTheme: true },
  render: () => <Example />,
  beforeEach: () => {
    definitions.list.mockReset().mockResolvedValueOnce(snapshot('first')).mockResolvedValue(snapshot(second))
    definitions.reload.mockReset().mockResolvedValue({ ok: true, revision: second })
    runs = []
    observers.clear()
    history.clear()
    definitions.launch.mockReset().mockImplementation(async ({ definition }) => {
      const id = 'run-' + (runs.length + 1)
      runs = [...runs, running(id, definition)]
      return { id }
    })
    commands.list.mockReset().mockImplementation(async () => runs)
    commands.stop.mockReset().mockResolvedValue({ ok: true })
    commands.output.subscribe.mockReset().mockImplementation(({ id, afterSequence }, observer) => {
      observers.set(id, observer)
      history.get(id)?.slice(afterSequence).forEach(event => observer.onData(event))
      return { unsubscribe: () => observers.delete(id) }
    })
  },
} satisfies Meta

export const MissingToken: StoryObj = {
  render: () => <Example hasToken={false} />,
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('status')).toHaveTextContent('Open the full URL')
    await expect(canvas.queryByRole('button')).not.toBeInTheDocument()
    await expect(canvas.queryByRole('heading', { name: 'Avalon' })).not.toBeInTheDocument()
    await expect(definitions.list).not.toHaveBeenCalled()
    await expect(definitions.reload).not.toHaveBeenCalled()
    await expect(commands.list).not.toHaveBeenCalled()
  },
}

export const InvalidToken: StoryObj = {
  beforeEach: () => {
    definitions.list.mockReset().mockRejectedValue(new Error('Unauthorized', { cause: new InvalidTokenError() }))
  },
  play: async ({ canvas }) => {
    await expect(await canvas.findByRole('status')).toHaveTextContent('Open the latest URL')
    await expect(canvas.queryByRole('button')).not.toBeInTheDocument()
    await expect(canvas.queryByRole('alert')).not.toBeInTheDocument()
    await expect(definitions.list).toHaveBeenCalledTimes(1)
  },
}

export const ExpiredOnReload: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    await canvas.findByRole('heading', { name: 'Web overview' })
    definitions.reload.mockRejectedValueOnce(new InvalidTokenError())
    await userEvent.click(canvas.getByRole('button', { name: 'Reload' }))
    await expect(await canvas.findByRole('status')).toHaveTextContent('Open the latest URL')
    await expect(canvas.queryByRole('button')).not.toBeInTheDocument()
    await expect(canvas.queryByRole('heading', { name: 'Avalon' })).not.toBeInTheDocument()
    await expect(definitions.list).toHaveBeenCalledTimes(1)
  },
}

export const Projects: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    const web = await canvas.findByRole('button', { name: 'web', expanded: true })
    const admin = canvas.getByRole('button', { name: 'admin', expanded: true })
    await expect(canvas.getByText(import.meta.env.AVALON_VERSION)).toBeVisible()
    const headings = () => canvas.getAllByRole('heading').map(node => node.textContent)
    await expect(headings()).toEqual(['Avalon', 'web', 'Web overview', 'build', 'admin', 'panel'])
    await expect(canvas.getAllByRole('article')).toHaveLength(3)
    await expect(canvas.queryByText('services')).not.toBeInTheDocument()

    web.focus()
    await userEvent.keyboard('{Enter}')
    await expect(web).toHaveAttribute('aria-expanded', 'false')
    await expect(headings()).toEqual(['Avalon', 'web', 'admin', 'panel'])
    await userEvent.tab()
    await expect(admin).toHaveFocus()
    await userEvent.keyboard(' ')
    await expect(canvas.queryByRole('article')).not.toBeInTheDocument()
    await userEvent.keyboard('{Enter}')
    await expect(headings()).toEqual(['Avalon', 'web', 'admin', 'panel'])

    const next = snapshot(second)
    next.projects.reverse()
    next.projects[0].files[0].document.title = 'Updated panel'
    definitions.list.mockResolvedValueOnce(next)
    await userEvent.click(canvas.getByRole('button', { name: 'Reload' }))
    await canvas.findByRole('heading', { name: 'Updated panel' })
    await expect(headings()).toEqual(['Avalon', 'admin', 'Updated panel', 'web'])
    web.focus()
    await userEvent.keyboard(' ')
    await expect(headings()).toEqual(['Avalon', 'admin', 'Updated panel', 'web', 'Web overview', 'build'])
    await expect(definitions.launch).not.toHaveBeenCalled()
  },
}

export const Empty: StoryObj = {
  beforeEach: () => {
    const data = snapshot('first')
    data.projects = data.projects.filter(project => project.id === 'services')
    definitions.list.mockReset().mockResolvedValue(data)
  },
  play: async ({ canvas }) => {
    await expect(await canvas.findByRole('status')).toHaveTextContent('No layouts configured.')
    await expect(canvas.queryByRole('heading', { level: 2 })).not.toBeInTheDocument()
    await expect(canvas.queryByRole('article')).not.toBeInTheDocument()
  },
}

let pending: ReturnType<typeof defer<Snapshot>>

function deferInitialList() {
  pending = defer<Snapshot>()
  definitions.list.mockReset().mockReturnValueOnce(pending.promise).mockResolvedValue(snapshot(second))
}

export const InitialFailure: StoryObj = {
  beforeEach: deferInitialList,
  play: async ({ canvas, userEvent }) => {
    await waitFor(() => expect(canvas.getByText('Loading dashboard…')).toBeVisible())
    await expect(canvas.queryByText('No layouts configured.')).not.toBeInTheDocument()
    pending.reject(new Error('Unavailable'))
    await expect(await canvas.findByRole('alert')).toHaveTextContent('Unavailable')
    await expect(canvas.queryByText('No layouts configured.')).not.toBeInTheDocument()
    const reload = canvas.getByRole('button', { name: 'Reload' })
    await userEvent.click(reload)
    await canvas.findByRole('heading', { name: 'Web overview' })
    definitions.reload.mockRejectedValueOnce(new Error('Connection lost'))
    await userEvent.click(reload)
    await expect(await canvas.findByRole('alert')).toHaveTextContent('Connection lost')
    await expect(canvas.getAllByRole('article')).toHaveLength(3)
  },
}

export const Reload: StoryObj = {
  render: () => <Example inspect />,
  play: async ({ canvas, userEvent }) => {
    const json = await canvas.findByLabelText('JSON viewer')
    const { projects, revision } = read(json)
    await expect(revision).toBe('first')
    await expect(projects.map(project => project.id)).toEqual(['web', 'admin'])
    const layouts = projects[0].layouts
    await expect(layouts.map(layout => layout.title)).toEqual(['Web overview', 'build'])
    await expect(layouts[0].owner).toEqual({ directory: '/config', projectId: 'web', fileId: 'overview' })
    const target = { directory: '/config', projectId: 'services', fileId: 'tools' }
    await expect(layouts[0].viewers).toEqual([
      { id: 'missing', definition: { ...target, commandId: 'test' }, command: null },
      { id: 'working', definition: { ...target, commandId: 'build' }, command },
    ])
    await expect(definitions.reload).not.toHaveBeenCalled()
    await userEvent.click(canvas.getByRole('button', { name: 'Reload' }))
    await waitFor(() => expect(read(json).revision).toBe(second))
    await expect(read(json).projects[0].layouts[0].viewers[0].command).toEqual(command)
    await expect(definitions.reload).toHaveBeenCalledTimes(1)
    await expect(definitions.launch).not.toHaveBeenCalled()
  },
}

export const FailedReload: StoryObj = {
  render: () => <Example inspect />,
  play: async ({ canvas, userEvent }) => {
    const json = await canvas.findByLabelText('JSON viewer')
    const previous = read(json)
    definitions.reload.mockResolvedValueOnce({ ok: false, errors: [{
      code: 'schema', filename: 'commands.toml', line: 7, column: 3, path: ['layout', 'root', 'id'], message: 'Invalid ID',
    }] })
    const button = canvas.getByRole('button', { name: 'Reload' })
    await userEvent.click(button)
    await expect(await canvas.findByRole('alert')).toHaveTextContent('commands.toml:7:3 — layout.root.id — Invalid ID')
    await expect(read(json)).toEqual(previous)
    await expect(definitions.list).toHaveBeenCalledTimes(1)
    definitions.list.mockRejectedValueOnce(new Error('Connection lost'))
    await userEvent.click(button)
    await waitFor(() => expect(canvas.getByRole('alert')).toHaveTextContent('Connection lost'))
    await expect(read(json)).toEqual(previous)
    await userEvent.click(button)
    await waitFor(() => expect(read(json).revision).toBe(second))
    await expect(canvas.queryByRole('alert')).not.toBeInTheDocument()
    await expect(definitions.launch).not.toHaveBeenCalled()
  },
}

export const LateList: StoryObj = {
  render: () => <Example inspect />,
  beforeEach: deferInitialList,
  play: async ({ canvas, userEvent }) => {
    await waitFor(() => expect(definitions.list).toHaveBeenCalledTimes(1))
    const [signal] = definitions.list.mock.calls[0]
    await userEvent.click(canvas.getByRole('button', { name: 'Reload' }))
    const json = await canvas.findByLabelText('JSON viewer')
    pending.resolve(snapshot('first'))
    await new Promise(requestAnimationFrame)
    await expect(signal.aborted).toBe(true)
    await expect(read(json).revision).toBe(second)
  },
}

const local = { title: 'Local build', env: { MODE: 'preview' }, run: { shell: 'echo ' + 'x'.repeat(500) } }
const testCommand = { title: 'Service tests', run: { shell: 'make test' } }

function previewSnapshot(recovered: boolean): Snapshot {
  const data = snapshot(recovered ? second : 'first')
  data.projects[0].files = [
    file({ id: 'local', commands: { build: local, unused: { title: 'Unlisted', run: { shell: 'unused' } } },
      layout: { type: 'viewer', kind: 'command', id: 'working', options: { commandId: 'build' } },
    }),
    file({ id: 'overview', commands: {}, layout: {
      type: 'stack', id: 'overview', options: { direction: 'horizontal', gap: 8 },
      items: [
        { size: '1fr', content: {
          type: 'grid', id: 'copies', options: { columns: ['1fr'], rows: ['1fr', '1fr'], gap: 4 },
          items: [
            { row: 1, column: 1, rowSpan: 1, columnSpan: 1, content: {
              type: 'viewer', kind: 'command', id: 'linked', options: { fileId: 'local', commandId: 'build' },
              wrap: [{ type: 'panel' }],
            } },
            { row: 2, column: 1, rowSpan: 1, columnSpan: 1, content: viewer('working', 'build') },
          ],
        } },
        { size: '1fr', content: {
          type: 'tabs', id: 'groups', options: { orientation: 'horizontal', label: 'Groups' },
          items: [
            { id: 'first', label: 'Summary', content: {
              ...viewer('summary', 'build'), wrap: [{ type: 'withTitle', options: { title: 'Service build' } }],
            } },
            { id: 'second', label: 'Details', content: {
              type: 'tabs', id: 'services', options: { orientation: 'vertical', label: 'Services' },
              items: [
                { id: 'build', label: 'Build', content: viewer('repeat', 'build') },
                { id: 'test', label: 'Test', content: viewer('missing', 'test') },
              ],
            } },
          ],
        } },
      ],
    } }),
  ]
  data.projects[2].files[0].document.layout = viewer('working', 'build')
  if (recovered) data.projects[1].files[0].document.commands.test = testCommand
  return data
}

export const LayoutHeights: StoryObj = {
  beforeEach: () => {
    const numeric = snapshot('first')
    const strings = snapshot(second)
    const layouts = (data: Snapshot) => data.projects.flatMap(project =>
      project.files.flatMap(({ document }) => document.layout ? [document.layout] : []))
    layouts(numeric).forEach((layout, index) => { layout.height = [0.5, 1, 2][index] })
    layouts(strings).forEach((layout, index) => { layout.height = (['320px', '40%', '.5fr'] as const)[index] })
    definitions.list.mockReset().mockResolvedValueOnce(numeric).mockResolvedValue(strings)
  },
  play: async ({ canvas, userEvent }) => {
    const articles = await canvas.findAllByRole('article')
    const check = async (heights: number[]) => {
      for (const [index, article] of articles.entries()) {
        const layout = article.querySelector('[data-layout-id]')!
        await expect(layout.getBoundingClientRect().height).toBeCloseTo(heights[index], 0)
      }
    }
    const vh = window.innerHeight
    await check([vh / 2, vh, vh * 2])
    await userEvent.click(canvas.getByRole('button', { name: 'Reload' }))
    await canvas.findByLabelText('Command services/tools/test')
    await check([320, vh * 0.4, vh])
    await expect(definitions.launch).not.toHaveBeenCalled()
  },
}

export const LayoutViewers: StoryObj = {
  beforeEach: () => {
    definitions.list.mockReset().mockResolvedValueOnce(previewSnapshot(false)).mockResolvedValue(previewSnapshot(true))
  },
  play: async ({ canvas, userEvent }) => {
    const [single, overview, admin] = await canvas.findAllByRole('article')
    for (const article of [single, overview, admin]) {
      const layout = article.querySelector('[data-layout-id]')!
      await expect(layout.getBoundingClientRect().height).toBeCloseTo(window.innerHeight * 0.75, 0)
    }
    const viewers = (article: HTMLElement) => [...article.querySelectorAll<HTMLElement>('[role="group"]')]
    const titles = (article: HTMLElement) => viewers(article).map(node => node.firstElementChild!.firstElementChild!.textContent)
    await expect(titles(single)).toEqual([local.title])
    await expect(titles(overview)).toEqual([local.title, command.title, command.title, command.title])
    await expect(titles(admin)).toEqual([command.title])
    await expect(canvas.getByRole('main')).not.toHaveTextContent('Unlisted')
    await expect(canvas.getByRole('heading', { name: 'Service build' })).toBeVisible()
    await expect(canvas.queryByRole('alert')).not.toBeInTheDocument()
    const [long, copy, summary, hidden] = viewers(overview)
    await expect(hidden).not.toBeVisible()
    await expect(long.clientHeight).toBeGreaterThan(0)
    await expect(long.scrollWidth).toBe(long.clientWidth)
    await expect(long.getBoundingClientRect().bottom).toBeLessThan(copy.getBoundingClientRect().top)
    await expect(long.getBoundingClientRect().right).toBeLessThan(summary.getBoundingClientRect().left)
    await expect(overview.scrollWidth).toBe(overview.clientWidth)
    await expect(overview.scrollHeight).toBe(overview.clientHeight)

    await userEvent.click(canvas.getByRole('tab', { name: 'Details' }))
    await expect(summary).not.toBeVisible()
    await expect(hidden).toBeVisible()
    await expect(canvas.getByRole('tablist', { name: 'Services' })).toHaveAttribute('aria-orientation', 'vertical')
    await userEvent.click(canvas.getByRole('tab', { name: 'Test' }))
    const panel = canvas.getByRole('tabpanel', { name: 'Test' })
    const error = canvas.getByRole('alert')
    await expect(panel).toContainElement(error)
    await expect(error).toHaveTextContent('Command not found: services/tools/test')
    await expect(error).toHaveTextContent('/config')
    await expect(copy).toBeVisible()
    await userEvent.click(canvas.getByRole('button', { name: 'Reload' }))
    const recovered = await canvas.findByLabelText('Command services/tools/test')
    await expect(panel).toContainElement(recovered)
    await expect(recovered).toBeVisible()
    await expect(recovered).toHaveTextContent(testCommand.title)
    await expect(error).not.toBeInTheDocument()
    await expect(copy).toBeVisible()
    await expect(definitions.launch).not.toHaveBeenCalled()
  },
}

function panel(node: HTMLElement) {
  const scope = within(node)
  const button = (name: string) => scope.getByRole('button', { name })
  return {
    node, scope,
    get run() { return button('Run') },
    get stop() { return button('Stop') },
    get output() { return scope.getByRole('region') },
  }
}

export const FollowLatestRun: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    const [a, b] = (await canvas.findAllByLabelText('Command services/tools/build')).map(panel)
    await expect(definitions.launch).not.toHaveBeenCalled()
    const pending = defer<{ id: string }>()
    definitions.launch.mockReturnValueOnce(pending.promise)
    await userEvent.dblClick(a.run)
    await expect(a.run).toBeDisabled()
    await expect(definitions.launch).toHaveBeenCalledTimes(1)
    await expect(definitions.launch).toHaveBeenCalledWith({ revision: 'first', definition: target, inputs: {} })
    runs = [running('one')]
    pending.resolve({ id: 'one' })
    await a.scope.findByRole('region')
    await waitFor(() => expect(within(a.scope.getByRole('button', { name: 'History' })).getByTitle('Running')).toBeVisible())
    await expect(canvas.queryByRole('combobox')).toBeNull()
    await expect(canvas.queryByRole('button', { name: 'Detach' })).toBeNull()
    emit('one', 'first line\n')
    await waitFor(() => expect(a.output).toHaveTextContent('first line'))
    emit('one', 'next line')
    await waitFor(() => expect(b.output).toHaveTextContent('first line next line'))
    await expect(a.output).toHaveTextContent('next line')
    await expect(commands.output.subscribe).toHaveBeenCalledTimes(1)
    await userEvent.click(a.run)
    await waitFor(() => expect(observers.has('run-2')).toBe(true))
    await expect(a.scope.getByRole('button', { name: 'History 2' })).toBeVisible()
    await expect(observers.has('one')).toBe(false)
    await expect(a.output).not.toHaveTextContent('first line')
    emit('run-2', 'new process')
    await waitFor(() => expect(a.output).toHaveTextContent('new process'))
    await userEvent.click(canvas.getByRole('button', { name: 'Reload' }))
    await canvas.findByLabelText('Command services/tools/test')
    await expect(a.output).toHaveTextContent('new process')
    await expect(b.output).toHaveTextContent('new process')
    await userEvent.click(canvas.getByRole('button', { name: 'web' }))
    await expect(observers.has('run-2')).toBe(true)
    await expect(commands.stop).not.toHaveBeenCalled()
    await expect(definitions.launch).toHaveBeenCalledTimes(2)
  },
}

export const RetainedOutput: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    const a = panel((await canvas.findAllByLabelText('Command services/tools/build'))[0])
    await userEvent.click(a.run)
    await a.scope.findByRole('region')
    emit('run-1', 'retained')
    definitions.launch.mockRejectedValueOnce(new Error('Cannot launch'))
    await userEvent.click(a.run)
    await expect(await a.scope.findByRole('alert')).toHaveTextContent('Cannot launch')
    await expect(a.output).toHaveTextContent('retained')
    observers.get('run-1')!.onError(new Error('Disconnected'))
    await a.scope.findByText('Disconnected')
    await expect(a.output).toHaveTextContent('retained')
    const web = canvas.getByRole('button', { name: 'web' })
    await userEvent.click(web)
    await userEvent.click(canvas.getByRole('button', { name: 'admin' }))
    emit('run-1', ' while detached')
    await userEvent.click(web)
    const reopened = panel(canvas.getAllByLabelText('Command services/tools/build')[0])
    await expect(commands.output.subscribe.mock.lastCall![0]).toEqual({ id: 'run-1', afterSequence: 1 })
    await waitFor(() => expect(reopened.output).toHaveTextContent('retained while detached'))
    commands.list.mockRejectedValue(new Error('Metadata unavailable'))
    emit('run-1', 17)
    await canvas.findByText(/Metadata unavailable/)
    await expect(reopened.scope.getAllByRole('status')[0]).toHaveTextContent('Command exited with code 17.')
    await expect(reopened.output).toHaveTextContent('retained while detached')
    await expect(reopened.stop).toBeDisabled()
    await expect(definitions.launch).toHaveBeenCalledTimes(2)
    await expect(commands.stop).not.toHaveBeenCalled()
  },
}

export const ReplayAfterReload: StoryObj = {
  beforeEach: () => {
    runs = [running('earlier'), running('old'), running('other', { ...target, directory: '/elsewhere' })]
    emit('old', 'finished before opening')
    emit('old', 0)
  },
  play: async ({ canvas }) => {
    const a = panel((await canvas.findAllByLabelText('Command services/tools/build'))[0])
    await waitFor(() => expect(a.output).toHaveTextContent('finished before opening'))
    await expect(commands.output.subscribe).toHaveBeenCalledTimes(1)
    await expect(a.node).toHaveTextContent('Command exited with code 0.')
    await expect(a.stop).toBeDisabled()
    await expect(definitions.launch).not.toHaveBeenCalled()
  },
}

export const StopWithFailedRefresh: StoryObj = {
  beforeEach: () => { runs = [running('one')] },
  play: async ({ canvas, userEvent }) => {
    const [a, b] = (await canvas.findAllByLabelText('Command services/tools/build')).map(panel)
    await a.scope.findByRole('region')
    commands.list.mockRejectedValue(new Error('Metadata unavailable'))
    await userEvent.click(a.stop)
    await canvas.findByText(/Metadata unavailable/)
    for (const viewer of [a, b]) {
      await expect(viewer.stop).toBeDisabled()
      await expect(viewer.node).toHaveTextContent('Stopping')
    }
    emit('one', 0)
    await waitFor(() => expect(a.scope.getAllByRole('status')[0]).toHaveTextContent('Command exited with code 0.'))
  },
}

export const StopDuringSwitch: StoryObj = {
  beforeEach: () => { runs = [running('one')] },
  play: async ({ canvas, userEvent }) => {
    const a = panel((await canvas.findAllByLabelText('Command services/tools/build'))[0])
    await a.scope.findByRole('region')
    const pending = defer<{ ok: boolean }>()
    commands.stop.mockReturnValueOnce(pending.promise)
    await userEvent.click(a.stop)
    runs = [...runs, running('two')]
    emit('two', 'newest')
    await userEvent.click(canvas.getByRole('button', { name: 'Reload' }))
    await waitFor(() => expect(a.output).toHaveTextContent('newest'))
    await expect(commands.stop).toHaveBeenCalledTimes(1)
    await expect(commands.stop).toHaveBeenCalledWith({ id: 'one' })
    pending.reject(new Error('Unable to stop one'))
    await waitFor(() => expect(a.stop).toBeEnabled())
    await expect(a.scope.queryByRole('alert')).toBeNull()
    await userEvent.click(a.stop)
    await expect(commands.stop).toHaveBeenLastCalledWith({ id: 'two' })
    await expect(commands.stop).toHaveBeenCalledTimes(2)
  },
}

export const StaleRevision: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    const a = panel((await canvas.findAllByLabelText('Command services/tools/build'))[0])
    definitions.launch.mockRejectedValueOnce(Object.assign(new Error('Changed'), { data: { code: 'CONFLICT' } }))
    await userEvent.click(a.run)
    await canvas.findByText(/Reload before running again/)
    await expect(a.run).toBeDisabled()
    await userEvent.click(canvas.getByRole('button', { name: 'Reload' }))
    await waitFor(() => expect(a.run).toBeEnabled())
    await expect(definitions.launch).toHaveBeenCalledTimes(1)
    await userEvent.click(a.run)
    await a.scope.findByRole('region')
    await expect(definitions.launch).toHaveBeenLastCalledWith({ revision: second, definition: target, inputs: {} })
  },
}

export const RetargetDuringLaunch: StoryObj = {
  beforeEach: () => {
    runs = [running('one')]
    const changed = snapshot(second)
    changed.projects[0].files[1].document.layout = viewer('again', 'test')
    changed.projects[1].files[0].document.commands.test = {
      ...testCommand, inputs: { code: { label: 'Code', secret: true } },
    }
    definitions.list.mockReset().mockResolvedValueOnce(snapshot('first')).mockResolvedValue(changed)
  },
  play: async ({ canvas, userEvent }) => {
    const [, b] = (await canvas.findAllByLabelText('Command services/tools/build')).map(panel)
    await b.scope.findByRole('region')
    const pending = defer<{ id: string }>()
    definitions.launch.mockReturnValueOnce(pending.promise)
    await userEvent.click(b.run)
    await userEvent.click(canvas.getByRole('button', { name: 'Reload' }))
    const [, replacement] = (await canvas.findAllByLabelText('Command services/tools/test')).map(panel)
    runs = [...runs, running('late')]
    pending.resolve({ id: 'late' })
    const [original] = canvas.getAllByLabelText('Command services/tools/build').map(panel)
    emit('late', 'late launch')
    await waitFor(() => expect(original.output).toHaveTextContent('late launch'))
    await expect(replacement.scope.queryByRole('region')).toBeNull()
    await expect(replacement.run).toBeEnabled()
    await expect(replacement.run).toHaveAttribute('aria-haspopup', 'dialog')
    await expect([...observers.keys()]).toEqual(['late'])
    await expect(commands.stop).not.toHaveBeenCalled()
    await expect(definitions.launch).toHaveBeenCalledTimes(1)
  },
}

export const RejectedDuringRun: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    const a = panel((await canvas.findAllByLabelText('Command services/tools/build'))[0])
    await userEvent.click(a.run)
    await a.scope.findByRole('region')
    observers.get('run-1')!.onError(new InvalidTokenError())
    await canvas.findByText(/Open the latest URL/)
    await expect(canvas.queryByRole('region')).toBeNull()
  },
}

export const LiveLayoutChanges: StoryObj = {
  beforeEach: () => {
    const changed = previewSnapshot(true)
    changed.projects[0].files.pop()
    definitions.list.mockReset().mockResolvedValueOnce(previewSnapshot(false)).mockResolvedValue(changed)
  },
  play: async ({ canvas, userEvent }) => {
    const [, overview, admin] = await canvas.findAllByRole('article')
    const [copy, summary] = within(overview).getAllByRole('group', { name: 'Command services/tools/build' }).map(panel)
    const other = panel(within(admin).getByRole('group'))
    await userEvent.click(copy.run)
    await copy.scope.findByRole('region')
    await expect(other.stop).toBeEnabled()
    emit('run-1', 'short output')
    await waitFor(() => expect(other.output).toHaveTextContent('short output'))
    const bottom = other.output.getBoundingClientRect().bottom
    const padding = parseFloat(getComputedStyle(other.node).paddingBottom)
    await expect(bottom).toBeCloseTo(admin.getBoundingClientRect().bottom - padding - 1, 0)
    await expect(within(canvas.getAllByRole('article')[0]).queryByRole('region')).toBeNull()
    await userEvent.click(canvas.getByRole('tab', { name: 'Details' }))
    emit('run-1', 'long output\n'.repeat(50))
    await userEvent.click(canvas.getByRole('tab', { name: 'Summary' }))
    await expect(summary.output).toHaveTextContent('long output')
    await expect(other.output.getBoundingClientRect().bottom).toBeCloseTo(bottom, 0)
    await expect(summary.output.scrollHeight).toBeGreaterThan(summary.output.clientHeight)
    summary.output.scrollTop = 40
    await expect(summary.output.scrollTop).toBe(40)
    await expect(summary.node.scrollTop).toBe(0)
    await expect(overview.scrollHeight).toBe(overview.clientHeight)
    await expect(overview.scrollWidth).toBe(overview.clientWidth)
    await userEvent.click(canvas.getByRole('button', { name: 'Reload' }))
    await waitFor(() => expect(overview).not.toBeInTheDocument())
    await expect(observers.has('run-1')).toBe(true)
    emit('run-1', 'still running')
    await waitFor(() => expect(other.output).toHaveTextContent('still running'))
    await expect(definitions.launch).toHaveBeenCalledTimes(1)
    await expect(commands.stop).not.toHaveBeenCalled()
  },
}

export const CommandHistory: StoryObj = {
  beforeEach: () => {
    runs = [
      { ...running('done'), startedAt: '2026-01-02T12:34:56Z' },
      running('earlier'), running('latest'), running('unrelated', { ...target, projectId: 'other' }),
    ]
    emit('done', 'retained log')
    emit('done', 7)
    emit('earlier', 'working')
    emit('latest', 'current log')
  },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const body = within(canvasElement.ownerDocument.body)
    const a = panel((await canvas.findAllByLabelText('Command services/tools/build'))[0])
    await waitFor(() => expect(a.output).toHaveTextContent('current log'))
    const historyButton = a.scope.getByRole('button', { name: 'History 3' })
    await userEvent.click(historyButton)
    const modal = within(await body.findByRole('dialog', { name: 'Build history' }))
    await expect(modal.getByRole('tablist', { name: 'Run history' })).toHaveAttribute('aria-orientation', 'vertical')
    const tabs = modal.getAllByRole('tab')
    await expect(tabs).toHaveLength(3)
    await expect(tabs[0]).toHaveAccessibleName(/Run 3 · Running/)
    await expect(tabs[0]).toHaveAttribute('aria-selected', 'true')
    await expect(modal.getByRole('region')).toHaveTextContent('current log')
    await expect(commands.output.subscribe).toHaveBeenCalledTimes(1)
    await userEvent.click(tabs[2])
    await expect(tabs[2]).toHaveAccessibleName(/Run 1 · Exit code 7/)
    await expect(within(tabs[2]).queryByTitle('Running')).toBeNull()
    await expect(modal.getByRole('region')).toHaveTextContent('retained log')
    await userEvent.keyboard('{ArrowUp}{Enter}')
    await waitFor(() => expect(tabs[1]).toHaveAttribute('aria-selected', 'true'))
    emit('earlier', ' live')
    emit('latest', ' updated')
    await waitFor(() => expect(modal.getByRole('region')).toHaveTextContent('working live'))
    await userEvent.click(modal.getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(body.queryByRole('dialog')).toBeNull())
    await expect([...observers.keys()]).toEqual(['latest'])
    await expect(a.output).toHaveTextContent('current log updated')
    await expect(commands.stop).not.toHaveBeenCalled()
    await expect(definitions.launch).not.toHaveBeenCalled()
  },
}

export const EmptyHistory: StoryObj = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    const body = within(canvasElement.ownerDocument.body)
    const [button] = await canvas.findAllByRole('button', { name: 'History' })
    await userEvent.click(button)
    await waitFor(() => expect(body.getByText('No runs yet.')).toBeVisible())
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(body.queryByRole('dialog')).toBeNull())
    await expect(commands.output.subscribe).not.toHaveBeenCalled()
    await expect(definitions.launch).not.toHaveBeenCalled()
  },
}

export const StopFromHistory: StoryObj = {
  beforeEach: () => {
    runs = [running('older'), running('latest')]
    emit('older', 'previous output')
    emit('latest', 'current output')
  },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const body = within(canvasElement.ownerDocument.body)
    const a = panel((await canvas.findAllByLabelText('Command services/tools/build'))[0])
    await userEvent.click(await a.scope.findByRole('button', { name: 'History 2' }))
    const modal = within(await body.findByRole('dialog', { name: 'Build history' }))
    const [latest, older] = modal.getAllByRole('tab')
    const stop = () => modal.getByRole('button', { name: 'Stop' })
    await userEvent.click(older)
    await expect(older).toHaveAccessibleName(/Run 1 · Running/)
    await waitFor(() => expect(within(older).getByTitle('Running')).toBeVisible())
    const pending = defer<{ ok: boolean }>()
    commands.stop.mockReturnValueOnce(pending.promise)
    await userEvent.dblClick(stop())
    await expect(commands.stop).toHaveBeenCalledTimes(1)
    await expect(commands.stop).toHaveBeenCalledWith({ id: 'older' })
    await userEvent.click(latest)
    pending.reject(new Error('Cannot stop older run'))
    await waitFor(() => expect(stop()).toBeEnabled())
    await expect(modal.queryByRole('alert')).toBeNull()
    await userEvent.click(older)
    await expect(modal.getByRole('alert')).toHaveTextContent('Cannot stop older run')
    commands.stop.mockImplementationOnce(async ({ id }) => {
      runs = runs.map(run => run.id === id ? { ...run, status: 'stopping' } : run)
      return { ok: true }
    })
    await userEvent.click(stop())
    await waitFor(() => expect(older).toHaveAccessibleName(/Stopping/))
    await expect(stop()).toBeDisabled()
    emit('older', 143)
    await waitFor(() => expect(older).toHaveAccessibleName(/Exit code 143/))
    await expect(stop()).toBeDisabled()
    await expect(modal.getByRole('region')).toHaveTextContent('previous output')
    await expect(within(older).queryByTitle('Running')).toBeNull()
    await expect(latest).toHaveAccessibleName(/Run 2 · Running/)
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(body.queryByRole('dialog')).toBeNull())
    await expect(a.output).toHaveTextContent('current output')
    await expect(a.stop).toBeEnabled()
    await expect(commands.stop.mock.calls).toEqual([[{ id: 'older' }], [{ id: 'older' }]])
    await expect(definitions.launch).not.toHaveBeenCalled()
  },
}

export const EarlierRunIndicator: StoryObj = {
  beforeEach: () => {
    runs = [running('older'), running('latest'), running('unrelated', { ...target, fileId: 'other' })]
    emit('latest', 0)
  },
  play: async ({ canvas, userEvent }) => {
    const a = panel((await canvas.findAllByLabelText('Command services/tools/build'))[0])
    const history = await a.scope.findByRole('button', { name: 'History 2' })
    await expect(a.stop).toBeDisabled()
    await waitFor(() => expect(within(history).getByTitle('Running')).toBeVisible())
    emit('older', 0)
    await userEvent.click(canvas.getByRole('button', { name: 'Reload' }))
    await waitFor(() => expect(within(history).queryByTitle('Running')).toBeNull())
    await expect(history).toHaveAccessibleName('History 2')
  },
}

export const ShortRunIndicator: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    const a = panel((await canvas.findAllByLabelText('Command services/tools/build'))[0])
    const history = a.scope.getByRole('button', { name: 'History' })
    const width = history.getBoundingClientRect().width
    await userEvent.click(a.run)
    const dot = await within(history).findByTitle('Running')
    await expect(dot).not.toBeVisible()
    await expect(a.stop).toBeEnabled()
    await expect(history.getBoundingClientRect().width).toBe(width)
    emit('run-1', 0)
    await waitFor(() => expect(within(history).queryByTitle('Running')).toBeNull())
    await expect(dot.getAnimations()).toHaveLength(0)
    await expect(dot).not.toBeVisible()
    await expect(history.getBoundingClientRect().width).toBe(width)
  },
}

function inputSnapshot(revision: string) {
  const data = snapshot(revision)
  data.projects[1].files[0].document.commands.build = {
    ...command, inputs: {
      account: { label: 'Account', secret: false },
      code: { label: 'Access code', secret: true },
    },
  }
  return data
}

function withInputs() {
  definitions.list.mockReset().mockResolvedValueOnce(inputSnapshot('first')).mockResolvedValue(inputSnapshot(second))
}

const sample = { account: ' demo-user ', code: '001728' }

async function inputDialog(canvasElement: HTMLElement) {
  const body = within(canvasElement.ownerDocument.body)
  const dialog = within(await body.findByRole('dialog', { name: 'Run Build' }))
  const account = dialog.getByLabelText(/Account/) as HTMLInputElement
  const code = dialog.getByLabelText(/Access code/) as HTMLInputElement
  await expect(account).toHaveValue('')
  await expect(code).toHaveValue('')
  return { account, code, submit: dialog.getByRole('button', { name: 'Run' }), cancel: dialog.getByRole('button', { name: 'Cancel' }) }
}

async function checkCleared({ account, code }: Awaited<ReturnType<typeof inputDialog>>) {
  await waitFor(() => expect(code).not.toBeInTheDocument())
  await expect(account).toHaveValue('')
  await expect(code).toHaveValue('')
  const retained = JSON.stringify([
    localStorage, sessionStorage, location.href, document.body.innerText,
    storyClient!.getMutationCache().getAll().map(mutation => mutation.state),
    storyClient!.getQueryCache().getAll().map(query => query.state),
  ], (_, value) => value instanceof Error ? value.message : value)
  await expect(retained.includes(sample.account.trim())).toBe(false)
  await expect(retained.includes(sample.code)).toBe(false)
}

export const FreshInputs: StoryObj = {
  beforeEach: withInputs,
  play: async ({ canvas, canvasElement, userEvent }) => {
    const [a, b] = (await canvas.findAllByLabelText('Command services/tools/build')).map(panel)
    await userEvent.click(a.run)
    const first = await inputDialog(canvasElement)
    await expect(first.account).toHaveFocus()
    await expect(first.account).toHaveAttribute('type', 'text')
    await expect(first.code).toHaveAttribute('type', 'password')
    await expect(first.account).toBeRequired()
    await expect(first.code).toBeRequired()
    await userEvent.type(first.account, sample.account)
    await userEvent.click(first.submit)
    await expect(definitions.launch).not.toHaveBeenCalled()
    await userEvent.type(first.code, sample.code)
    const pending = defer<{ id: string }>()
    definitions.launch.mockReturnValueOnce(pending.promise)
    await userEvent.dblClick(first.submit)
    await checkCleared(first)
    await expect(a.run).toBeDisabled()
    await expect(definitions.launch).toHaveBeenCalledTimes(1)
    await expect(definitions.launch).toHaveBeenCalledWith({ definition: target, revision: 'first', inputs: sample })
    runs = [running('one')]
    pending.resolve({ id: 'one' })
    await b.scope.findByRole('region')
    await checkCleared(first)
    await userEvent.click(a.run)
    const next = await inputDialog(canvasElement)
    await userEvent.type(next.account, 'other')
    await userEvent.type(next.code, '000012{Enter}')
    await a.scope.findByRole('button', { name: 'History 2' })
    await expect(definitions.launch).toHaveBeenCalledTimes(2)
    await expect(definitions.launch).toHaveBeenLastCalledWith({
      definition: target, revision: 'first', inputs: { account: 'other', code: '000012' },
    })
    await expect(runs.map(run => run.status)).toEqual(['running', 'running'])
    await expect(commands.stop).not.toHaveBeenCalled()
  },
}

export const CancelAndFailInputs: StoryObj = {
  beforeEach: withInputs,
  play: async ({ canvas, canvasElement, userEvent }) => {
    const a = panel((await canvas.findAllByLabelText('Command services/tools/build'))[0])
    for (const action of ['cancel', 'escape', 'fail']) {
      await userEvent.click(a.run)
      const fields = await inputDialog(canvasElement)
      await userEvent.type(fields.account, sample.account)
      await userEvent.type(fields.code, sample.code)
      if (action === 'cancel') await userEvent.click(fields.cancel)
      else if (action === 'escape') await userEvent.keyboard('{Escape}')
      else {
        definitions.launch.mockRejectedValueOnce(new Error(sample.code))
        await userEvent.click(fields.submit)
        await expect(await a.scope.findByRole('alert')).toHaveTextContent('Could not launch command')
      }
      await checkCleared(fields)
      await expect(definitions.launch).toHaveBeenCalledTimes(action === 'fail' ? 1 : 0)
    }
    await userEvent.click(a.run)
    const retry = await inputDialog(canvasElement)
    definitions.launch.mockRejectedValueOnce(new InvalidTokenError())
    await userEvent.type(retry.account, sample.account)
    await userEvent.type(retry.code, sample.code)
    await userEvent.click(retry.submit)
    await canvas.findByText(/Open the latest URL/)
    await checkCleared(retry)
  },
}

export const StaleInputs: StoryObj = {
  beforeEach: withInputs,
  play: async ({ canvas, canvasElement, userEvent }) => {
    const a = panel((await canvas.findAllByLabelText('Command services/tools/build'))[0])
    definitions.launch.mockRejectedValueOnce(Object.assign(new Error('Changed'), { data: { code: 'CONFLICT' } }))
    await userEvent.click(a.run)
    const old = await inputDialog(canvasElement)
    await userEvent.type(old.account, sample.account)
    await userEvent.type(old.code, sample.code)
    await userEvent.click(old.submit)
    await canvas.findByText(/Reload before running again/)
    await checkCleared(old)
    await expect(a.run).toBeDisabled()
    await userEvent.click(canvas.getByRole('button', { name: 'Reload' }))
    await waitFor(() => expect(a.run).toBeEnabled())
    await userEvent.click(a.run)
    const fresh = await inputDialog(canvasElement)
    await expect(definitions.launch).toHaveBeenCalledTimes(1)
    await userEvent.type(fresh.account, 'fresh')
    await userEvent.type(fresh.code, '010203')
    await userEvent.click(fresh.submit)
    await a.scope.findByRole('region')
    await expect(definitions.launch).toHaveBeenLastCalledWith({
      revision: second, definition: target, inputs: { account: 'fresh', code: '010203' },
    })
  },
}

export const ReloadDuringPrompt: StoryObj = {
  beforeEach: withInputs,
  play: async ({ canvas, canvasElement, userEvent }) => {
    const reload = defer<Awaited<ReturnType<Definitions['reload']>>>()
    definitions.reload.mockReturnValueOnce(reload.promise)
    const a = panel((await canvas.findAllByLabelText('Command services/tools/build'))[0])
    await userEvent.click(canvas.getByRole('button', { name: 'Reload' }))
    await userEvent.click(a.run)
    const old = await inputDialog(canvasElement)
    await userEvent.type(old.account, sample.account)
    await userEvent.type(old.code, sample.code)
    reload.resolve({ ok: true, revision: second })
    await checkCleared(old)
    await userEvent.click(a.run)
    const fresh = await inputDialog(canvasElement)
    await userEvent.click(fresh.cancel)
    await expect(definitions.launch).not.toHaveBeenCalled()
  },
}

export const AccessLostDuringPrompt: StoryObj = {
  beforeEach: () => {
    withInputs()
    runs = [running('one')]
  },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const a = panel((await canvas.findAllByLabelText('Command services/tools/build'))[0])
    await a.scope.findByRole('region')
    await userEvent.click(a.run)
    const fields = await inputDialog(canvasElement)
    await userEvent.type(fields.account, sample.account)
    await userEvent.type(fields.code, sample.code)
    observers.get('one')!.onError(new InvalidTokenError())
    await canvas.findByText(/Open the latest URL/)
    await checkCleared(fields)
    await expect(definitions.launch).not.toHaveBeenCalled()
  },
}

export const AllCommands: StoryObj = {
  beforeEach: () => {
    const data = previewSnapshot(false)
    data.projects[2].files.push(file({ id: 'tools', commands: { build: command } }))
    definitions.list.mockReset().mockResolvedValue(data)
  },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const body = within(canvasElement.ownerDocument.body)
    const web = await canvas.findByRole('button', { name: 'web' })
    await userEvent.click(web)
    await userEvent.click(canvas.getByRole('button', { name: 'Commands' }))
    const list = within(await body.findByRole('dialog', { name: 'All commands' }))
    await expect(list.getAllByRole('tab')).toHaveLength(4)
    await userEvent.click(list.getByRole('tab', { name: /services\/tools\/build/ }))
    await userEvent.click(list.getByRole('tab', { name: /admin\/tools\/build/ }))
    await expect(definitions.launch).not.toHaveBeenCalled()
    await userEvent.click(list.getByRole('button', { name: 'Run' }))
    await expect(definitions.launch).toHaveBeenCalledWith({
      definition: { ...target, projectId: 'admin' }, inputs: {}, revision: 'first',
    })
    await userEvent.click(list.getByRole('tab', { name: /Unlisted/ }))
    await userEvent.click(list.getByRole('button', { name: 'Run' }))
    await expect(definitions.launch).toHaveBeenLastCalledWith({
      definition: { directory: '/config', projectId: 'web', fileId: 'local', commandId: 'unused' },
      revision: 'first', inputs: {},
    })
    await userEvent.click(list.getByRole('button', { name: 'Close' }))
    await canvas.findByRole('button', { name: 'web', expanded: false })
    await expect(definitions.launch).toHaveBeenCalledTimes(2)
  },
}

export const CommandsWithoutLayouts: StoryObj = {
  beforeEach: () => {
    const data = inputSnapshot('first')
    data.projects = [data.projects[1]]
    definitions.list.mockReset().mockResolvedValue(data)
  },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const body = within(canvasElement.ownerDocument.body)
    await canvas.findByText('No layouts configured.')
    await userEvent.click(canvas.getByRole('button', { name: 'Commands' }))
    const list = within(await body.findByRole('dialog', { name: 'All commands' }))
    const run = list.getByRole('button', { name: 'Run' })
    await userEvent.click(run)
    const cancelled = await inputDialog(canvasElement)
    await userEvent.type(cancelled.code, sample.code)
    await userEvent.click(cancelled.cancel)
    await checkCleared(cancelled)
    await expect(definitions.launch).not.toHaveBeenCalled()
    for (const stale of [false, true]) {
      if (stale) definitions.launch.mockRejectedValueOnce(Object.assign(new Error('Changed'), { data: { code: 'CONFLICT' } }))
      await userEvent.click(run)
      const prompt = await inputDialog(canvasElement)
      await userEvent.type(prompt.account, sample.account)
      await userEvent.type(prompt.code, sample.code)
      await userEvent.click(prompt.submit)
      await checkCleared(prompt)
      await expect(definitions.launch).toHaveBeenLastCalledWith({ definition: target, inputs: sample, revision: 'first' })
      if (!stale) await list.findByRole('region')
    }
    await list.findByRole('alert')
    await expect(run).toBeDisabled()
    await expect(definitions.launch).toHaveBeenCalledTimes(2)
  },
}

export const AllRuns: StoryObj = {
  beforeEach: () => {
    definitions.list.mockReset().mockResolvedValueOnce(snapshot('first'))
      .mockResolvedValue({ directory: '/config', revision: second, projects: [] })
    runs = [running('removed'), running('previous', { ...target, directory: '/old' }),
      { ...running('raw'), definition: undefined }]
    emit('removed', 'still running')
    emit('previous', 'old log')
    emit('previous', 3)
    emit('raw', 'raw output')
  },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const body = within(canvasElement.ownerDocument.body)
    await canvas.findByRole('heading', { name: 'Web overview' })
    await userEvent.click(canvas.getByRole('button', { name: 'Reload' }))
    await canvas.findByText('No layouts configured.')
    await userEvent.click(canvas.getByRole('button', { name: 'Runs' }))
    const list = within(await body.findByRole('dialog', { name: 'All runs' }))
    const tabs = list.getAllByRole('tab')
    await expect(tabs).toHaveLength(3)
    await expect(tabs[0]).toHaveAccessibleName(/Raw run raw/)
    const output = () => list.getByRole('region')
    await waitFor(() => expect(output()).toHaveTextContent('raw output'))
    await userEvent.click(list.getByRole('tab', { name: /\/old.*Exit code 3/ }))
    await waitFor(() => expect(output()).toHaveTextContent('old log'))
    const stop = () => list.getByRole('button', { name: 'Stop' })
    await expect(stop()).toBeDisabled()
    await userEvent.click(list.getByRole('tab', { name: /services\/tools\/build.*\/config/ }))
    await waitFor(() => expect(output()).toHaveTextContent('still running'))
    emit('removed', ' more')
    await waitFor(() => expect(output()).toHaveTextContent('still running more'))
    await expect(commands.stop).not.toHaveBeenCalled()
    await userEvent.click(stop())
    await expect(commands.stop).toHaveBeenCalledTimes(1)
    await expect(commands.stop).toHaveBeenCalledWith({ id: 'removed' })
    emit('removed', 0)
    await waitFor(() => expect(stop()).toBeDisabled())
    await expect(definitions.launch).not.toHaveBeenCalled()
  },
}

export const RunsWithoutLayouts: StoryObj = {
  beforeEach: () => {
    definitions.list.mockReset().mockResolvedValue({ directory: '/config', revision: second, projects: [] })
    runs = [running('orphan')]
    emit('orphan', 'retained on startup')
  },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await canvas.findByText('No layouts configured.')
    await userEvent.click(canvas.getByRole('button', { name: 'Runs' }))
    const body = within(canvasElement.ownerDocument.body)
    const list = within(await body.findByRole('dialog', { name: 'All runs' }))
    await waitFor(() => expect(list.getByRole('region')).toHaveTextContent('retained on startup'))
    commands.stop.mockRejectedValueOnce(new InvalidTokenError())
    await userEvent.click(list.getByRole('button', { name: 'Stop' }))
    await expect(await canvas.findByRole('status')).toHaveTextContent('Open the latest URL')
    await expect(body.queryByRole('dialog')).not.toBeInTheDocument()
    await expect(definitions.launch).not.toHaveBeenCalled()
  },
}

export const RunTitles: StoryObj = {
  beforeEach: () => {
    runs = [running('previous', { ...target, directory: '/old' }), running('current'), running('latest')]
    emit('latest', 'Compilation failed')
    emit('latest', 1)
  },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await canvas.findByRole('heading', { name: 'Web overview' })
    await userEvent.click(canvas.getByRole('button', { name: 'Runs' }))
    const page = within(canvasElement.ownerDocument.body)
    const list = within(await page.findByRole('dialog', { name: 'All runs' }))
    const [latest, current, previous] = list.getAllByRole('tab')
    await expect(latest).toHaveAccessibleName(/Build.*services\/tools\/build.*Exit code 1.*#3/)
    await expect(current).toHaveAccessibleName(/Build.*services\/tools\/build.*Running.*#2/)
    await expect(latest).not.toHaveTextContent('/config')
    await expect(current).not.toHaveTextContent('/config')
    await expect(previous).not.toHaveTextContent('Build')
    await expect(previous).toHaveTextContent('/old')
    await expect(list.getByRole('tabpanel')).toHaveTextContent('Build')
    await userEvent.keyboard('{Escape}')
  },
}
