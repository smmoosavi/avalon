import type { Meta, StoryObj } from '@storybook/react-vite'
import { StrictMode, useCallback, useState } from 'react'
import { expect, waitFor, within } from 'storybook/test'
import { LiveTerminal } from '../../shared/live-terminal'
import { PlaybackItems, StoryPlayback, type PlaybackStep } from '../../shared/live-terminal/story-playback'
import { CommandOutputSource } from './index'

type Output = ConstructorParameters<typeof CommandOutputSource>[0]
type Options = Parameters<Output['subscribe']>[1]
type Connection = { input: Parameters<Output['subscribe']>[0]; options: Options; closed: boolean }
type Item =
  | { type: 'output'; sequence: number; data: string | number[] }
  | { type: 'exit'; sequence: number }
  | { type: 'viewer'; viewer: 'first' | 'second'; attached: boolean }
  | { type: 'remember' | 'stale-exit' | 'interrupt' | 'error' }
const delay = (ms = 350): PlaybackStep<Item> => ({ type: 'delay', ms })
const item = (value: Item): PlaybackStep<Item> => ({ type: 'item', value })
const replaySteps: readonly PlaybackStep<Item>[] = [
  delay(), item({ type: 'output', sequence: 1, data: 'replay\n\u001b[3' }),
  item({ type: 'output', sequence: 2, data: '1mred ' }), item({ type: 'output', sequence: 3, data: [0xf0, 0x9f] }),
  item({ type: 'remember' }), delay(), item({ type: 'viewer', viewer: 'first', attached: false }),
  delay(), item({ type: 'viewer', viewer: 'second', attached: false }), delay(),
  item({ type: 'viewer', viewer: 'second', attached: true }), delay(), item({ type: 'stale-exit' }),
  item({ type: 'output', sequence: 3, data: [0xf0, 0x9f] }),
  item({ type: 'output', sequence: 4, data: [0x8c, 0x8d] }), delay(),
  item({ type: 'output', sequence: 5, data: '\u001b[0m\n' }), item({ type: 'output', sequence: 6, data: [0xe2] }),
  item({ type: 'exit', sequence: 7 }), delay(), item({ type: 'viewer', viewer: 'first', attached: true }),
]
const failureSteps: readonly PlaybackStep<Item>[] = [
  delay(), item({ type: 'output', sequence: 1, data: 'useful output\n' }), item({ type: 'interrupt' }), delay(),
  item({ type: 'viewer', viewer: 'first', attached: false }), item({ type: 'viewer', viewer: 'second', attached: false }), delay(),
  item({ type: 'viewer', viewer: 'first', attached: true }), delay(),
  item({ type: 'output', sequence: 2, data: 'resumed\n' }), item({ type: 'exit', sequence: 3 }),
]
const errorSteps: readonly PlaybackStep<Item>[] = [
  delay(), item({ type: 'output', sequence: 1, data: 'retained before failure' }), item({ type: 'error' }), delay(),
  item({ type: 'output', sequence: 2, data: 'stale data' }),
]
class SubscriptionFixture {
  connections: Connection[] = []
  saved?: Connection
  output: Output = {
    subscribe: (input, options) => {
      const connection = { input, options, closed: false }
      this.connections.push(connection)
      return { unsubscribe: () => { connection.closed = true } }
    },
  }
  deliver(value: Exclude<Item, { type: 'viewer' }>) {
    const options = this.latest.options
    if (value.type === 'output') {
      const bytes = typeof value.data === 'string' ? new TextEncoder().encode(value.data) : value.data
      options.onData({ id: String(value.sequence), data: {
        sequence: value.sequence, timestamp: '', type: 'output', encoding: 'base64', data: btoa(String.fromCharCode(...bytes)),
      } })
    } else if (value.type === 'exit') options.onData({ id: String(value.sequence), data: {
      sequence: value.sequence, timestamp: '', type: 'exit', exitCode: 7, signal: null,
    } })
    else if (value.type === 'remember') this.saved = this.latest
    else if (value.type === 'stale-exit') this.saved!.options.onData({ id: '99', data: { sequence: 99, timestamp: '', type: 'exit', exitCode: 0, signal: null } })
    else if (value.type === 'interrupt') options.onComplete()
    else options.onError({ message: 'Access denied.' })
  }
  get latest() { return this.connections[this.connections.length - 1]! }
}
function Example({ fixture, steps }: { fixture: SubscriptionFixture; steps: readonly PlaybackStep<Item>[] }) {
  const [source] = useState(() => new CommandOutputSource(fixture.output, 'command-id'))
  const [first, setFirst] = useState(true)
  const [second, setSecond] = useState(true)
  const deliver = useCallback((value: Item) => {
    if (value.type === 'viewer') (value.viewer === 'first' ? setFirst : setSecond)(value.attached)
    else fixture.deliver(value)
  }, [fixture])
  return <StrictMode><StoryPlayback steps={steps} deliver={deliver}>
    {first && <LiveTerminal source={source} label="First viewer" />}
    {second && <LiveTerminal source={source} label="Second viewer" />}
  </StoryPlayback></StrictMode>
}
const meta = { title: 'Terminal/CommandOutputSource' } satisfies Meta
export default meta
const arrived = async (canvas: ReturnType<typeof within>, step: number) => {
  await waitFor(() => expect(canvas.getByRole('table').querySelector(`[data-step="${step}"]`)).toHaveAttribute('data-arrived', 'true'), { timeout: 6000 })
}
let replayFixture: SubscriptionFixture
export const ReplayResumeAndDecode: StoryObj = {
  beforeEach: () => { replayFixture = new SubscriptionFixture() },
  render: () => <Example fixture={replayFixture} steps={replaySteps} />,
  play: async ({ canvas }) => {
    const fixture = replayFixture
    await waitFor(() => expect(fixture.connections.filter(c => !c.closed)).toHaveLength(1))
    await arrived(canvas, 4)
    await expect(within(canvas.getByRole('region', { name: 'Second viewer' })).getByText('red')).toHaveStyle({ color: 'rgb(187, 0, 0)' })
    await arrived(canvas, 6)
    await expect(fixture.saved!.closed).toBe(false)
    await arrived(canvas, 8)
    await waitFor(() => expect(fixture.saved!.closed).toBe(true))
    await arrived(canvas, 10)
    await waitFor(() => expect(fixture.latest.input).toEqual({ id: 'command-id', afterSequence: 3 }))
    await arrived(canvas, 18)
    await expect(canvas.getByRole('region', { name: 'Second viewer' }).textContent).toBe('replay\nred 🌍\n�')
    await expect(canvas.getByRole('status')).toHaveTextContent('Command exited with code 7.')
    await expect(fixture.latest.closed).toBe(true)
    const count = fixture.connections.length
    await arrived(canvas, replaySteps.length - 1)
    await expect(canvas.getByRole('region', { name: 'First viewer' }).textContent).toBe('replay\nred 🌍\n�')
    await expect(fixture.connections).toHaveLength(count)
  },
}
let failureFixture: SubscriptionFixture
export const InterruptedStream: StoryObj = {
  beforeEach: () => { failureFixture = new SubscriptionFixture() },
  render: () => <Example fixture={failureFixture} steps={failureSteps} />,
  play: async ({ canvas }) => {
    const fixture = failureFixture
    await arrived(canvas, 2)
    await expect(canvas.getAllByRole('status')[0]).toHaveTextContent('Output stream ended before command completion.')
    await expect(canvas.getByRole('region', { name: 'First viewer' }).textContent).toBe('useful output\n')
    await arrived(canvas, 7)
    await waitFor(() => expect(fixture.latest.input).toEqual({ id: 'command-id', afterSequence: 1 }))
    await arrived(canvas, failureSteps.length - 1)
    await expect(canvas.getByRole('region').textContent).toBe('useful output\nresumed\n')
  },
}
let errorFixture: SubscriptionFixture
export const TransportError: StoryObj = {
  beforeEach: () => { errorFixture = new SubscriptionFixture() },
  render: () => <Example fixture={errorFixture} steps={errorSteps} />,
  play: async ({ canvas }) => {
    await arrived(canvas, errorSteps.length - 1)
    await expect(canvas.getAllByRole('status')[0]).toHaveTextContent('Access denied.')
    await expect(canvas.getByRole('region', { name: 'First viewer' }).textContent).toBe('retained before failure')
    await expect(errorFixture.latest.closed).toBe(true)
  },
}

export const SynchronousReplay: StoryObj = {
  render: () => <SynchronousExample />,
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('region').textContent).toBe('already finished')
    await expect(canvas.getByRole('status')).toHaveTextContent('Command ended with signal SIGTERM.')
    await expect(synchronousUnsubscribes).toBe(1)
  },
  beforeEach: () => { synchronousUnsubscribes = 0 },
}
let synchronousUnsubscribes = 0
const synchronousEvents: readonly Parameters<Options['onData']>[0][] = [
  { id: '1', data: { type: 'output', sequence: 1, timestamp: '', encoding: 'base64', data: btoa('already finished') } },
  { id: '2', data: { type: 'exit', sequence: 2, timestamp: '', exitCode: 0, signal: 'SIGTERM' } },
]
const synchronousItems = synchronousEvents.map(value => ({ type: 'item' as const, value }))
function SynchronousExample() {
  const [source] = useState(() => new CommandOutputSource({ subscribe: (_input, options) => {
    synchronousEvents.forEach(event => options.onData(event))
    options.onComplete()
    return { unsubscribe: () => { synchronousUnsubscribes++ } }
  } }, 'finished-command'))
  return <StrictMode>
    <LiveTerminal source={source} />
    <PlaybackItems steps={synchronousItems} arrived={synchronousItems.length} />
  </StrictMode>
}
