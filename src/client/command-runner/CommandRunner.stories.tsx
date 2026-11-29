import type { Meta, StoryObj } from '@storybook/react-vite'
import { StrictMode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { expect, fireEvent, fn, waitFor } from 'storybook/test'
import type { CommandInfo, StartCommand } from '../../server/commands/manager'
import type { CommandEvent } from '../../server/commands/output-store'
import { CommandOutputSource } from '../command-output/CommandOutputSource'
import { CommandRunner, type CommandRunnerData } from './CommandRunner'

type Output = ConstructorParameters<typeof CommandOutputSource>[0]
type Listener = Parameters<Output['subscribe']>[1]
class Fixture implements CommandRunnerData {
  commands: CommandInfo[] = []
  events = new Map<string, CommandEvent[]>()
  listeners = new Map<string, Set<Listener>>()
  gate?: Promise<void>
  failure?: string
  stopFailure?: string
  stopGate?: Promise<void>
  listFailure?: string
  list = async () => {
    if (this.listFailure) throw new Error(this.listFailure)
    return this.commands.map(item => ({ ...item }))
  }
  start = fn(async (input: StartCommand) => {
    await this.gate
    if (this.failure) throw new Error(this.failure)
    const id = `command-${this.commands.length + 1}`
    this.commands.push({ ...input, id, args: input.args ?? [], cwd: '/tmp', label: input.label ?? input.executable,
      cols: 80, rows: 24, status: 'running', startedAt: '', endedAt: null, exitCode: null, signal: null, lastSequence: 0, error: null })
    return { id }
  })
  stop = fn(async (id: string) => {
    await this.stopGate
    if (this.stopFailure) throw new Error(this.stopFailure)
    this.finish(id, 143)
  })
  source = (id: string) => new CommandOutputSource({ subscribe: (input, options) => {
    const listeners = this.listeners.get(id) ?? new Set<Listener>()
    this.listeners.set(id, listeners)
    listeners.add(options)
    for (const event of this.events.get(id) ?? []) {
      if (event.sequence > input.afterSequence) options.onData({ id: String(event.sequence), data: event })
    }
    return { unsubscribe: () => { listeners.delete(options) } }
  } }, id)
  emit(id: string, event: CommandEvent) {
    this.events.set(id, [...(this.events.get(id) ?? []), event])
    for (const listener of this.listeners.get(id) ?? []) listener.onData({ id: String(event.sequence), data: event })
  }
  write(id: string, text: string) {
    this.emit(id, { type: 'output', encoding: 'base64', data: btoa(text), sequence: (this.events.get(id)?.length ?? 0) + 1, timestamp: '' })
  }
  finish(id: string, exitCode = 0) {
    Object.assign(this.commands.find(item => item.id === id)!, { status: 'exited', exitCode })
    this.emit(id, { type: 'exit', exitCode, signal: null, sequence: (this.events.get(id)?.length ?? 0) + 1, timestamp: '' })
  }
}
let fixture: Fixture
const meta = {
  title: 'App/CommandRunner',
  beforeEach: () => { fixture = new Fixture() },
  render: () => <StrictMode><QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>
    <CommandRunner data={fixture} />
  </QueryClientProvider></StrictMode>,
} satisfies Meta
export default meta

export const RunAndStream: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    let release!: () => void
    fixture.gate = new Promise<void>(resolve => { release = resolve })
    const command = `printf '%s\\n' 'hello
world' | tr 'a-z' 'A-Z'`
    await userEvent.click(canvas.getByLabelText('Command'))
    await userEvent.paste(command)
    await expect(canvas.getByLabelText('Command')).toHaveValue(command)
    await userEvent.click(canvas.getByRole('button', { name: 'Run' }))
    await expect(canvas.getByRole('button', { name: 'Run' })).toBeDisabled()
    // A second form submission must not bypass the pending-request guard.
    fireEvent.submit(canvas.getByLabelText('Command').closest('form')!)
    await expect(fixture.start).toHaveBeenCalledTimes(1)
    await expect(fixture.start).toHaveBeenCalledWith({ executable: '/bin/sh', args: ['-c', command], label: command })
    release()
    await waitFor(() => expect(fixture.listeners.get('command-1')?.size).toBe(1))
    fixture.write('command-1', 'HELLO ')
    await waitFor(() => expect(canvas.getByRole('region', { name: 'Terminal output' })).toHaveTextContent('HELLO'))
    fixture.write('command-1', 'WORLD\n')
    await waitFor(() => expect(canvas.getByRole('region', { name: 'Terminal output' })).toHaveTextContent('HELLO WORLD'))
    fixture.finish('command-1', 7)
    await waitFor(() => expect(canvas.getByRole('status', { name: 'Command status' })).toHaveTextContent('Command exited with code 7.'))
    await expect(canvas.getByRole('button', { name: 'Stop' })).toBeDisabled()
    await expect(fixture.stop).not.toHaveBeenCalled()
  },
}

export const FailuresPreserveOutput: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Run' }))
    await expect(canvas.getByText('Enter a command to run.')).toBeVisible()
    await expect(fixture.start).not.toHaveBeenCalled()
    await userEvent.type(canvas.getByLabelText('Command'), 'printf useful')
    await userEvent.click(canvas.getByRole('button', { name: 'Run' }))
    await waitFor(() => expect(fixture.listeners.get('command-1')?.size).toBe(1))
    fixture.write('command-1', 'useful output')
    fixture.failure = 'Unauthorized. Open the latest token URL.'
    await userEvent.click(canvas.getByRole('button', { name: 'Run' }))
    await expect(canvas.findByText(/Could not run command: Unauthorized/)).resolves.toBeVisible()
    await expect(canvas.getByRole('region', { name: 'Terminal output' })).toHaveTextContent('useful output')
    for (const listener of fixture.listeners.get('command-1') ?? []) listener.onError({ message: 'Stream disconnected' })
    await expect(canvas.findByText('Stream disconnected')).resolves.toBeVisible()
    await expect(canvas.getByRole('region', { name: 'Terminal output' })).toHaveTextContent('useful output')
    fixture.stopFailure = 'Server unavailable'
    await userEvent.click(canvas.getByRole('button', { name: 'Stop' }))
    await expect(canvas.findByText('Could not stop command: Server unavailable')).resolves.toBeVisible()
  },
}

export const SwitchDetachAndStop: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByLabelText('Command'), 'first')
    await userEvent.click(canvas.getByRole('button', { name: 'Run' }))
    await waitFor(() => expect(fixture.listeners.get('command-1')?.size).toBe(1))
    fixture.write('command-1', 'first output\n')
    await userEvent.clear(canvas.getByLabelText('Command'))
    await userEvent.type(canvas.getByLabelText('Command'), 'second')
    await userEvent.click(canvas.getByRole('button', { name: 'Run' }))
    await waitFor(() => expect(fixture.listeners.get('command-2')?.size).toBe(1))
    await expect(fixture.listeners.get('command-1')?.size).toBe(0)
    fixture.write('command-1', 'while detached\n')
    await userEvent.selectOptions(canvas.getByLabelText('View command'), 'command-1')
    await expect(canvas.getByRole('region', { name: 'Terminal output' })).toHaveTextContent('first output while detached')
    await userEvent.selectOptions(canvas.getByLabelText('View command'), '')
    await expect(canvas.queryByRole('region', { name: 'Terminal output' })).not.toBeInTheDocument()
    await expect(fixture.stop).not.toHaveBeenCalled()
    fixture.finish('command-1')
    await userEvent.selectOptions(canvas.getByLabelText('View command'), 'command-1')
    await expect(canvas.getByRole('region', { name: 'Terminal output' })).toHaveTextContent('while detached')
    await userEvent.selectOptions(canvas.getByLabelText('View command'), 'command-2')
    await userEvent.click(canvas.getByRole('button', { name: 'Stop' }))
    await expect(fixture.stop).toHaveBeenCalledTimes(1)
    await expect(fixture.stop).toHaveBeenCalledWith('command-2')
  },
}

export const ReattachExistingCommands: StoryObj = {
  beforeEach: async () => {
    await fixture.start({ executable: 'printf', args: ['retained'], label: 'Already finished' })
    fixture.write('command-1', 'retained after reload\n')
    fixture.finish('command-1')
    fixture.start.mockClear()
  },
  play: async ({ canvas }) => {
    await expect(canvas.findByRole('region', { name: 'Terminal output' })).resolves.toHaveTextContent('retained after reload')
    await waitFor(() => expect(canvas.getByRole('status', { name: 'Command status' })).toHaveTextContent('Command exited with code 0.'))
    await expect(fixture.start).not.toHaveBeenCalled()
    await expect(fixture.stop).not.toHaveBeenCalled()
  },
}

export const SwitchWhileStopping: StoryObj = {
  beforeEach: async () => {
    await fixture.start({ executable: 'first' })
    await fixture.start({ executable: 'second' })
    fixture.start.mockClear()
  },
  play: async ({ canvas, userEvent }) => {
    let release!: () => void
    fixture.stopGate = new Promise<void>(resolve => { release = resolve })
    fixture.stopFailure = 'Stop request failed'
    await waitFor(() => expect(fixture.listeners.get('command-2')?.size).toBe(1))
    await userEvent.click(canvas.getByRole('button', { name: 'Stop' }))
    await userEvent.selectOptions(canvas.getByLabelText('View command'), 'command-1')
    await expect(canvas.getByRole('button', { name: 'Stop' })).toBeDisabled()
    release()
    await waitFor(() => expect(canvas.getByRole('button', { name: 'Stop' })).toBeEnabled())
    await expect(canvas.queryByText('Could not stop command: Stop request failed')).not.toBeInTheDocument()
    await userEvent.selectOptions(canvas.getByLabelText('View command'), 'command-2')
    await expect(canvas.getByText('Could not stop command: Stop request failed')).toBeVisible()
    await userEvent.selectOptions(canvas.getByLabelText('View command'), 'command-1')
    fixture.stopFailure = undefined
    await userEvent.click(canvas.getByRole('button', { name: 'Stop' }))
    await expect(fixture.stop).toHaveBeenCalledTimes(2)
    await expect(fixture.stop).toHaveBeenLastCalledWith('command-1')
  },
}

export const CompletionDuringMetadataFailure: StoryObj = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByLabelText('Command'), 'printf retained')
    await userEvent.click(canvas.getByRole('button', { name: 'Run' }))
    await waitFor(() => expect(fixture.listeners.get('command-1')?.size).toBe(1))
    await waitFor(() => expect(canvas.getByRole('status', { name: 'Command status' })).toHaveTextContent('Running'))
    fixture.listFailure = 'Metadata unavailable'
    fixture.write('command-1', 'retained output')
    fixture.finish('command-1', 9)
    const status = canvas.getByRole('status', { name: 'Command status' })
    await waitFor(() => expect(status).toHaveTextContent('Command exited with code 9.'))
    await expect(status).toBeVisible()
    await waitFor(() => expect(canvas.getByText(/Could not load commands: Metadata unavailable/)).toBeVisible(), { timeout: 4000 })
    await expect(status).toHaveTextContent('Command exited with code 9.')
    await expect(canvas.getByRole('region', { name: 'Terminal output' })).toHaveTextContent('retained output')
    await expect(canvas.getByRole('button', { name: 'Stop' })).toBeDisabled()
  },
}
