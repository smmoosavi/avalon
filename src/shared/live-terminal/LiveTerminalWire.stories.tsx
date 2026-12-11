import { createWire } from '@forminator/react-wire'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { StrictMode, useState } from 'react'
import { expect, userEvent, waitFor } from 'storybook/test'
import {
  LiveTerminalCollector, LiveTerminalControl, LiveTerminalViewer,
  useLiveTerminalWire, type LiveTerminalWire, type LiveTerminalSnapshot, type TerminalViewFns, type TerminalOutputSnapshot,
} from './index'
import { StoryOutputSource } from './story-source'

const meta = { title: 'Terminal/LiveTerminalWire' } satisfies Meta
export default meta

const snapshot = (text: string, state: TerminalOutputSnapshot['state'] = 'active'): TerminalOutputSnapshot => ({
  items: [{ id: 0, runs: [{ text, style: {} }] }], state,
})
const text = (wire: LiveTerminalWire) => wire.getValue().items.flatMap(item => item.runs.map(run => run.text)).join('')

let direct: LiveTerminalWire
let alternate: LiveTerminalWire
function SnapshotExample() {
  const [wire, setWire] = useState(direct)
  return <StrictMode>
    <button onClick={() => setWire(alternate)}>Switch viewer wire</button>
    <LiveTerminalViewer wire$={wire} />
  </StrictMode>
}
export const SnapshotOnly: StoryObj = {
  beforeEach: () => {
    direct = createWire<LiveTerminalSnapshot, TerminalViewFns>(snapshot('Preloaded snapshot'))
    alternate = createWire<LiveTerminalSnapshot, TerminalViewFns>(snapshot('Alternate snapshot'))
  },
  render: () => <SnapshotExample />,
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('region')).toHaveTextContent('Preloaded snapshot')
    const completed = snapshot('Published directly', 'completed')
    direct.setValue(completed)
    await waitFor(() => expect(canvas.getByRole('region')).toHaveTextContent('Published directly'))
    await expect(canvas.getByRole('status')).toHaveTextContent('Output complete.')
    await expect(direct.getValue()).toBe(completed)
    direct.setValue(snapshot('Retained after failure', 'failed'))
    await waitFor(() => expect(canvas.getByRole('status')).toHaveTextContent('Output unavailable.'))
    await expect(canvas.getByRole('region')).toHaveTextContent('Retained after failure')
    await userEvent.click(canvas.getByRole('button', { name: 'Switch viewer wire' }))
    direct.setValue(snapshot('Ignored old wire'))
    await expect(canvas.getByRole('region')).toHaveTextContent('Alternate snapshot')
    alternate.setValue(snapshot('Updated alternate'))
    await waitFor(() => expect(canvas.getByRole('region')).toHaveTextContent('Updated alternate'))
  },
}

let retained: StoryOutputSource
let retainedWire: LiveTerminalWire
function SeparatedExample() {
  const [visible, setVisible] = useState(true)
  const [collecting, setCollecting] = useState(true)
  return <StrictMode><LiveTerminalControl wire$={retainedWire}>
    {collecting && <LiveTerminalCollector source={retained} />}
    <button onClick={() => setVisible(value => !value)}>Toggle viewers</button>
    <button onClick={() => setCollecting(false)}>Detach collector</button>
    {visible && <>
      <LiveTerminalViewer label="First viewer" />
      <LiveTerminalViewer label="Second viewer" />
    </>}
  </LiveTerminalControl></StrictMode>
}
export const CollectWhileViewersUnmounted: StoryObj = {
  beforeEach: () => {
    retained = new StoryOutputSource('initial\n')
    retainedWire = createWire<LiveTerminalSnapshot, TerminalViewFns>(snapshot(''))
  },
  render: () => <SeparatedExample />,
  play: async ({ canvas }) => {
    await expect(retained.listeners.size).toBe(1)
    const first = retainedWire.getValue().items[0]
    await userEvent.click(canvas.getByRole('button', { name: 'Toggle viewers' }))
    await expect(canvas.queryByRole('region')).toBeNull()
    await expect(retained.listeners.size).toBe(1)
    retained.append('collected while hidden\n')
    await expect(retainedWire.getValue()).toBe(retained.getSnapshot())
    await expect(retainedWire.getValue().items[0]).toBe(first)
    retained.update({ ...retained.getSnapshot(), state: 'completed', message: 'Finished while hidden.' })
    await userEvent.click(canvas.getByRole('button', { name: 'Toggle viewers' }))
    for (const output of canvas.getAllByRole('region')) {
      await expect(output.textContent).toBe('initial\ncollected while hidden\n')
    }
    for (const status of canvas.getAllByRole('status')) await expect(status).toHaveTextContent('Finished while hidden.')
    const last = retainedWire.getValue()
    const stale = [...retained.listeners]
    await userEvent.click(canvas.getByRole('button', { name: 'Detach collector' }))
    await expect(retained.listeners.size).toBe(0)
    retained.append('late data')
    stale.forEach(listener => listener())
    await expect(retainedWire.getValue()).toBe(last)
    await expect(canvas.getAllByRole('region')[0]!.textContent).toBe('initial\ncollected while hidden\n')
  },
}

let contextWire: LiveTerminalWire
let explicitWire: LiveTerminalWire
let overrideSource: StoryOutputSource
const resolved: LiveTerminalWire[] = []
function CaptureWire() {
  const wire = useLiveTerminalWire()
  resolved.push(wire)
  return null
}
function OverrideExample() {
  const [rerenders, setRerenders] = useState(0)
  return <StrictMode><LiveTerminalControl>
    <CaptureWire />
    <button onClick={() => setRerenders(value => value + 1)}>Rerender {rerenders}</button>
    <LiveTerminalControl wire$={contextWire}>
      <LiveTerminalCollector source={overrideSource} wire$={explicitWire} />
      <LiveTerminalViewer label="Context viewer" />
      <LiveTerminalViewer wire$={explicitWire} label="Explicit viewer" />
    </LiveTerminalControl>
  </LiveTerminalControl></StrictMode>
}
export const ExplicitWireAndStableControl: StoryObj = {
  beforeEach: () => {
    resolved.length = 0
    contextWire = createWire<LiveTerminalSnapshot, TerminalViewFns>(snapshot('Context snapshot'))
    explicitWire = createWire<LiveTerminalSnapshot, TerminalViewFns>(snapshot(''))
    overrideSource = new StoryOutputSource('Explicit source')
  },
  render: () => <OverrideExample />,
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('region', { name: 'Context viewer' })).toHaveTextContent('Context snapshot')
    await expect(canvas.getByRole('region', { name: 'Explicit viewer' })).toHaveTextContent('Explicit source')
    await userEvent.click(canvas.getByRole('button'))
    await expect(resolved.length).toBeGreaterThan(2)
    await expect(resolved.every(wire => wire === resolved[0])).toBe(true)
    overrideSource.append(' updated')
    await waitFor(() => expect(canvas.getByRole('region', { name: 'Explicit viewer' })).toHaveTextContent('Explicit source updated'))
    await expect(text(contextWire)).toBe('Context snapshot')
    contextWire.setValue(snapshot('Context updated'))
    await waitFor(() => expect(canvas.getByRole('region', { name: 'Context viewer' })).toHaveTextContent('Context updated'))
  },
}

/** Exercises synchronous attachment, late callbacks, and notifications during cleanup. */
class ReentrantSource extends StoryOutputSource {
  readonly callbacks: (() => void)[] = []
  override subscribe = (listener: () => void) => {
    this.callbacks.push(listener)
    this.listeners.add(listener)
    this.append('attached\n')
    return () => {
      this.listeners.delete(listener)
      this.append('detached\n')
      listener()
    }
  }
  notifyStale() { this.callbacks.forEach(listener => listener()) }
}
let switchingFirst: ReentrantSource
let switchingSecond: ReentrantSource
let switchingWire: LiveTerminalWire
let nextWire: LiveTerminalWire
function SwitchingExample() {
  const [source, setSource] = useState(switchingFirst)
  const [wire, setWire] = useState(switchingWire)
  const [collecting, setCollecting] = useState(true)
  return <StrictMode><LiveTerminalControl wire$={wire}>
    <button onClick={() => setSource(switchingSecond)}>Switch source</button>
    <button onClick={() => setWire(nextWire)}>Switch wire</button>
    <button onClick={() => setCollecting(false)}>Detach</button>
    {collecting && <LiveTerminalCollector source={source} />}
    <LiveTerminalViewer />
  </LiveTerminalControl></StrictMode>
}
export const SwitchSourceAndWire: StoryObj = {
  beforeEach: () => {
    switchingFirst = new ReentrantSource('first\n')
    switchingSecond = new ReentrantSource('second\n')
    switchingWire = createWire<LiveTerminalSnapshot, TerminalViewFns>(snapshot(''))
    nextWire = createWire<LiveTerminalSnapshot, TerminalViewFns>(snapshot('preexisting'))
  },
  render: () => <SwitchingExample />,
  play: async ({ canvas }) => {
    await expect(switchingFirst.listeners.size).toBe(1)
    await expect(switchingWire.getValue()).toBe(switchingFirst.getSnapshot())
    await userEvent.click(canvas.getByRole('button', { name: 'Switch source' }))
    await expect(switchingFirst.listeners.size).toBe(0)
    await expect(switchingSecond.listeners.size).toBe(1)
    const second = switchingWire.getValue()
    switchingFirst.append('stale output')
    switchingFirst.notifyStale()
    await expect(switchingWire.getValue()).toBe(second)
    await expect(canvas.getByRole('region').textContent).toBe(text(switchingWire))
    await userEvent.click(canvas.getByRole('button', { name: 'Switch wire' }))
    await expect(nextWire.getValue()).toBe(switchingSecond.getSnapshot())
    const abandoned = switchingWire.getValue()
    switchingSecond.append('new wire only\n')
    switchingSecond.notifyStale()
    await expect(switchingWire.getValue()).toBe(abandoned)
    await waitFor(() => expect(canvas.getByRole('region').textContent).toBe(text(nextWire)))
    // Another writer may publish before this collector unmounts. Cleanup must retain it.
    const otherOwner = snapshot('Another owner', 'failed')
    nextWire.setValue(otherOwner)
    await userEvent.click(canvas.getByRole('button', { name: 'Detach' }))
    await expect(switchingSecond.listeners.size).toBe(0)
    switchingSecond.notifyStale()
    await expect(nextWire.getValue()).toBe(otherOwner)
    await expect(canvas.getByRole('region')).toHaveTextContent('Another owner')
    await expect(canvas.getByRole('status')).toHaveTextContent('Output unavailable.')
  },
}
