import { useState } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, waitFor } from 'storybook/test'
import type { DiscoveredFile } from '../shared/command-configuration'
import { defer } from '../shared/defer'
import App from './App'
import { InvalidTokenError } from './response'
import type { Definitions } from './dashboard/DashboardData'
import type { Snapshot, dashboardModel } from './dashboard/model'

const second = '00000000-0000-4000-8000-000000000002'
const command = { title: 'Build', run: { shell: 'make' } }
const viewer = (id: string, commandId: string) => ({
  type: 'viewer' as const, kind: 'command' as const, id,
  options: { projectId: 'services', fileId: 'tools', commandId },
})

function file(document: Omit<DiscoveredFile['document'], 'version' | 'title'>): DiscoveredFile {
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
        file({ id: 'overview', commands: {}, layout: {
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

const definitions = {
  list: fn<Definitions['list']>(),
  reload: fn<Definitions['reload']>(),
  launch: fn(),
}

function Example({ hasToken = true }: { hasToken?: boolean }) {
  const [client] = useState(() => new QueryClient())
  return <QueryClientProvider client={client}>
    <App hasToken={hasToken} definitions={definitions} />
  </QueryClientProvider>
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
    await expect(canvas.queryByLabelText('JSON viewer')).not.toBeInTheDocument()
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
    await canvas.findByLabelText('JSON viewer')
    definitions.reload.mockRejectedValueOnce(new InvalidTokenError())
    await userEvent.click(canvas.getByRole('button', { name: 'Reload' }))
    await expect(await canvas.findByRole('status')).toHaveTextContent('Open the latest URL')
    await expect(canvas.queryByRole('button')).not.toBeInTheDocument()
    await expect(canvas.queryByLabelText('JSON viewer')).not.toBeInTheDocument()
    await expect(definitions.list).toHaveBeenCalledTimes(1)
  },
}

export const Reload: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    const json = await canvas.findByLabelText('JSON viewer')
    const { projects, revision } = read(json)
    await expect(revision).toBe('first')
    await expect(projects.map(project => project.id)).toEqual(['web', 'admin'])
    const layouts = projects[0].layouts
    await expect(layouts.map(layout => layout.title)).toEqual(['overview', 'build'])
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

let pending: ReturnType<typeof defer<Snapshot>>

export const LateList: StoryObj = {
  beforeEach: () => {
    pending = defer<Snapshot>()
    definitions.list.mockReset().mockReturnValueOnce(pending.promise).mockResolvedValue(snapshot(second))
  },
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
