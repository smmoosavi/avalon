import { AccessControl } from './AccessControl'
import { ApiProvider, type Api } from './ApiProvider'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, waitFor } from 'storybook/test'
import type { DiscoveredFile } from '../shared/command-configuration'
import { defer } from '../shared/defer'
import { JsonViewer } from '../shared/json-viewer'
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
    filename: document.id + '.commands.yaml',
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
  launch: fn(),
}

function ModelInspector() {
  const { model, reload, error } = useDashboardData()
  return <>
    <button onClick={() => reload()}>Reload</button>
    {error && <div role="alert">{error.message}</div>}
    {model && <JsonViewer value={model} />}
  </>
}

function Example({ hasToken = true, inspect = false }: { hasToken?: boolean; inspect?: boolean }) {
  return <AccessControl initial={hasToken ? 'present' : 'missing'}>
    <ApiProvider api={{ definitions }}>
      {inspect ? <DashboardDataProvider><ModelInspector /></DashboardDataProvider> : <App />}
    </ApiProvider>
  </AccessControl>
}

function read(viewer: HTMLElement): ReturnType<typeof dashboardModel> {
  return JSON.parse(viewer.querySelector('code')!.textContent!)
}

export default {
  title: 'App/Dashboard',
  parameters: { layout: 'fullscreen' },
  render: () => <Example />,
  beforeEach: () => {
    definitions.list.mockReset().mockResolvedValueOnce(snapshot('first')).mockResolvedValue(snapshot(second))
    definitions.reload.mockReset().mockResolvedValue({ ok: true, revision: second })
    definitions.launch.mockClear()
  },
} satisfies Meta

export const MissingToken: StoryObj = {
  render: () => <Example hasToken={false} />,
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('status')).toHaveTextContent('Open the full URL')
    await expect(canvas.queryByRole('button')).not.toBeInTheDocument()
    await expect(canvas.queryByRole('heading', { name: 'Dashboard' })).not.toBeInTheDocument()
    await expect(definitions.list).not.toHaveBeenCalled()
    await expect(definitions.reload).not.toHaveBeenCalled()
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
    await expect(canvas.queryByRole('heading', { name: 'Dashboard' })).not.toBeInTheDocument()
    await expect(definitions.list).toHaveBeenCalledTimes(1)
  },
}

export const Projects: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    const web = await canvas.findByRole('button', { name: 'web', expanded: true })
    const admin = canvas.getByRole('button', { name: 'admin', expanded: true })
    const headings = () => canvas.getAllByRole('heading').map(node => node.textContent)
    await expect(headings()).toEqual(['Dashboard', 'web', 'Web overview', 'build', 'admin', 'panel'])
    await expect(canvas.getAllByRole('article')).toHaveLength(3)
    await expect(canvas.queryByText('services')).not.toBeInTheDocument()

    web.focus()
    await userEvent.keyboard('{Enter}')
    await expect(web).toHaveAttribute('aria-expanded', 'false')
    await expect(headings()).toEqual(['Dashboard', 'web', 'admin', 'panel'])
    await userEvent.tab()
    await expect(admin).toHaveFocus()
    await userEvent.keyboard(' ')
    await expect(canvas.queryByRole('article')).not.toBeInTheDocument()
    await userEvent.keyboard('{Enter}')
    await expect(headings()).toEqual(['Dashboard', 'web', 'admin', 'panel'])

    const next = snapshot(second)
    next.projects.reverse()
    next.projects[0].files[0].document.title = 'Updated panel'
    definitions.list.mockResolvedValueOnce(next)
    await userEvent.click(canvas.getByRole('button', { name: 'Reload' }))
    await canvas.findByRole('heading', { name: 'Updated panel' })
    await expect(headings()).toEqual(['Dashboard', 'admin', 'Updated panel', 'web'])
    web.focus()
    await userEvent.keyboard(' ')
    await expect(headings()).toEqual(['Dashboard', 'admin', 'Updated panel', 'web', 'Web overview', 'build'])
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
      code: 'schema', filename: 'commands.yaml', line: 7, column: 3, path: ['layout', 'id'], message: 'Invalid ID',
    }] })
    const button = canvas.getByRole('button', { name: 'Reload' })
    await userEvent.click(button)
    await expect(await canvas.findByRole('alert')).toHaveTextContent('commands.yaml:7:3 — layout.id — Invalid ID')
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

export const LayoutPreviews: StoryObj = {
  beforeEach: () => {
    definitions.list.mockReset().mockResolvedValueOnce(previewSnapshot(false)).mockResolvedValue(previewSnapshot(true))
  },
  play: async ({ canvas, userEvent }) => {
    const [single, overview, admin] = await canvas.findAllByRole('article')
    const content = (node: HTMLElement) => JSON.parse(node.textContent!)
    const previews = (article: HTMLElement) => [...article.querySelectorAll('pre')]
    await expect(previews(single).map(content)).toEqual([local])
    await expect(previews(overview).map(content)).toEqual([local, command, command, command])
    await expect(previews(admin).map(content)).toEqual([command])
    await expect(canvas.getByRole('main')).not.toHaveTextContent('Unlisted')
    await expect(canvas.getByRole('heading', { name: 'Service build' })).toBeVisible()
    await expect(canvas.queryByRole('alert')).not.toBeInTheDocument()
    const [long, copy, summary, hidden] = previews(overview)
    await expect(hidden).not.toBeVisible()
    await expect(long.clientHeight).toBeGreaterThan(0)
    await expect(long.scrollWidth).toBeGreaterThan(long.clientWidth)
    await expect(long.scrollHeight).toBeGreaterThan(long.clientHeight)
    long.scrollTo(50, 20)
    await expect(long.scrollLeft).toBeGreaterThan(0)
    await expect(long.scrollTop).toBeGreaterThan(0)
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
    await expect(content(recovered)).toEqual(testCommand)
    await expect(error).not.toBeInTheDocument()
    await expect(copy).toBeVisible()
    await expect(definitions.launch).not.toHaveBeenCalled()
  },
}
