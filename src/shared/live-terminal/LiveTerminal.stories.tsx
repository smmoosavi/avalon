import type { Meta, StoryObj } from '@storybook/react-vite'
import { StrictMode, useCallback, useRef, useState } from 'react'
import { expect, waitFor, within } from 'storybook/test'
import { LiveTerminal, type TerminalOutputSnapshot } from './index'
import { PlaybackItems, StoryPlayback, type PlaybackStep } from './story-playback'
import { StoryOutputSource } from './story-source'

const meta = { title: 'Terminal/LiveTerminal', component: LiveTerminal } satisfies Meta<typeof LiveTerminal>
export default meta

type Item =
  | { type: 'output'; text: string; target?: 'first' }
  | { type: 'completed' | 'failed'; message: string }
  | { type: 'switch'; text: string }
  | { type: 'detach' }
const chunk = (text: string): PlaybackStep<Item> => ({ type: 'item', value: { type: 'output', text } })
const delay = (ms = 400): PlaybackStep<Item> => ({ type: 'delay', ms })

// These stored lists are also the visible script beneath each terminal.
const replay: readonly PlaybackStep<Item>[] = [
  chunk('replayed\n'), delay(), chunk('\u001b[3'), delay(), chunk('1mred 🌍\nsecond line\nunfinished'),
  delay(), chunk(' line, still red'), delay(), chunk('\nthird red line\n'),
  delay(), chunk('\u001b[0mplain again\n'), delay(),
  { type: 'item', value: { type: 'completed', message: 'Finished successfully.' } },
]
const failure: readonly PlaybackStep<Item>[] = [
  chunk('replayed\n'), delay(), { type: 'item', value: { type: 'failed', message: 'Connection lost.' } },
]
const lifecycle: readonly PlaybackStep<Item>[] = [
  chunk('replayed\n'), delay(), { type: 'item', value: { type: 'switch', text: 'another command\n' } }, delay(),
  { type: 'item', value: { type: 'output', text: 'old source update', target: 'first' } }, delay(),
  { type: 'item', value: { type: 'detach' } },
]
const historySteps: readonly PlaybackStep<Item>[] = [
  chunk('\u001b[31m' + Array.from({ length: 1000 }, (_, index) => `line ${index}\n`).join('') + 'tail'),
  delay(), chunk(' extended\nnext'), delay(), chunk('\u001b[0m plain\n'),
]
const formattingSteps: readonly PlaybackStep<Item>[] = [
  chunk('plain\n\u001b['), delay(), chunk('1;34mbold blue\n'), delay(), chunk('still blue\npart'),
  delay(), chunk(' of the same line\n'), delay(), chunk('\u001b[22m'),
  delay(), chunk('blue\n\u001b[0mnormal\n\n<script>literal</script>'),
]

class Scenario {
  first = new StoryOutputSource()
  second = new StoryOutputSource()
  initialOutputSnapshot?: TerminalOutputSnapshot
  rememberOutput(snapshot: TerminalOutputSnapshot) { this.initialOutputSnapshot ??= snapshot }
}
function Example({ scenario, steps }: { scenario: Scenario; steps: readonly PlaybackStep<Item>[] }) {
  const [source, setSource] = useState(scenario.first)
  const [mounted, setMounted] = useState(true)
  const active = useRef(scenario.first)
  const stableDeliver = useCallback((item: Item) => {
    if (item.type === 'switch') {
      scenario.second.append(item.text)
      active.current = scenario.second
      setSource(scenario.second)
    }
    else if (item.type === 'output') {
      const target = item.target === 'first' ? scenario.first : active.current
      target.append(item.text)
      scenario.rememberOutput(target.getSnapshot())
    }
    else if (item.type === 'detach') setMounted(false)
    else active.current.update({ ...active.current.getSnapshot(), state: item.type, message: item.message })
  }, [scenario, active])
  return <StrictMode><StoryPlayback steps={steps} deliver={stableDeliver}>
    {mounted && <LiveTerminal source={source} />}
  </StoryPlayback></StrictMode>
}
const scenario = () => new Scenario()
const terminal = (canvas: ReturnType<typeof within>) => within(canvas.getByRole('region', { name: 'Terminal output' }))
const arrived = async (canvas: ReturnType<typeof within>, step: number) => {
  await waitFor(() => expect(canvas.getByRole('table', { name: 'Playback items' }).querySelector(`[data-step="${step}"]`)).toHaveAttribute('data-arrived', 'true'), { timeout: 6000 })
}
let replayScenario: Scenario
export const ReplayAndLive: StoryObj = {
  beforeEach: () => { replayScenario = scenario() },
  render: () => <Example scenario={replayScenario} steps={replay} />,
  play: async ({ canvas }) => {
    const output = canvas.getByRole('region')
    await arrived(canvas, 0)
    await expect(output.textContent).toBe('replayed\n')
    await expect(canvas.getByRole('table')).toHaveTextContent('Queued')
    await arrived(canvas, 2)
    await expect(output.textContent).toBe('replayed\n')
    await arrived(canvas, 4)
    await expect(terminal(canvas).getByText('red 🌍')).toHaveStyle({ color: 'rgb(187, 0, 0)' })
    await arrived(canvas, 8)
    await expect(terminal(canvas).getByText('line, still red')).toHaveStyle({ color: 'rgb(187, 0, 0)' })
    await expect(terminal(canvas).getByText('third red line')).toHaveStyle({ color: 'rgb(187, 0, 0)' })
    await arrived(canvas, replay.length - 1)
    await expect(terminal(canvas).getByText('plain again')).toHaveStyle({ color: 'rgb(129, 199, 132)' })
    await expect(canvas.getByRole('status')).toHaveTextContent('Finished successfully.')
    await expect(output.textContent).toBe('replayed\nred 🌍\nsecond line\nunfinished line, still red\nthird red line\nplain again\n')
  },
}
let failureScenario: Scenario
export const FailurePreservesOutput: StoryObj = {
  beforeEach: () => { failureScenario = scenario() },
  render: () => <Example scenario={failureScenario} steps={failure} />,
  play: async ({ canvas }) => {
    await arrived(canvas, failure.length - 1)
    await expect(canvas.getByRole('status')).toHaveTextContent('Connection lost.')
    await expect(canvas.getByRole('region').textContent).toBe('replayed\n')
  },
}
let lifecycleScenario: Scenario
export const SwitchAndDetach: StoryObj = {
  beforeEach: () => { lifecycleScenario = scenario() },
  render: () => <Example scenario={lifecycleScenario} steps={lifecycle} />,
  play: async ({ canvas }) => {
    await arrived(canvas, 4)
    await expect(canvas.getByRole('region').textContent).toBe('another command\n')
    await arrived(canvas, lifecycle.length - 1)
    await waitFor(() => expect(canvas.queryByRole('region')).toBeNull())
    await waitFor(() => expect(lifecycleScenario.first.listeners.size + lifecycleScenario.second.listeners.size).toBe(0))
  },
}
let historyScenario: Scenario
export const IncrementalHistory: StoryObj = {
  beforeEach: () => {
    historyScenario = scenario()
  },
  render: () => <Example scenario={historyScenario} steps={historySteps} />,
  play: async ({ canvas }) => {
    const output = canvas.getByRole('region')
    await arrived(canvas, 0)
    // Capture at delivery: the next chunk may arrive before play resumes on a busy browser.
    const before = historyScenario.initialOutputSnapshot!
    const completedNodes = Array.from(output.children).slice(0, 1000)
    const mutations: MutationRecord[] = []
    const observer = new MutationObserver(records => mutations.push(...records))
    completedNodes.forEach(node => observer.observe(node, { subtree: true, childList: true, characterData: true, attributes: true }))
    try {
      await arrived(canvas, 2)
      const after = historyScenario.first.getSnapshot()
      for (let index = 0; index < 1000; index++) {
        if (after.items[index] !== before.items[index]) throw new Error(`Historical line ${index} replaced`)
        if (output.children[index] !== completedNodes[index]) throw new Error(`Historical line ${index} remounted`)
      }
      await expect(before.items[1000]!.runs.map(run => run.text).join('')).toBe('tail')
      await expect(after.items[1000]!.id).toBe(before.items[1000]!.id)
      await expect(terminal(canvas).getByText('next')).toHaveStyle({ color: 'rgb(187, 0, 0)' })
      await arrived(canvas, 4)
      await expect(terminal(canvas).getByText('plain')).toHaveStyle({ color: 'rgb(129, 199, 132)' })
      await expect(terminal(canvas).getByText('next')).toHaveStyle({ color: 'rgb(187, 0, 0)' })
      await expect(mutations).toHaveLength(0)
    } finally { observer.disconnect() }
  },
}
let formattingScenario: Scenario
export const FormattingAcrossItems: StoryObj = {
  beforeEach: () => { formattingScenario = scenario() },
  render: () => <Example scenario={formattingScenario} steps={formattingSteps} />,
  play: async ({ canvas }) => {
    await arrived(canvas, 0)
    await expect(canvas.getByRole('region').textContent).toBe('plain\n')
    await arrived(canvas, 2)
    await expect(terminal(canvas).getByText('bold blue')).toHaveStyle({ color: 'rgb(0, 0, 187)', fontWeight: '900' })
    await arrived(canvas, formattingSteps.length - 1)
    await expect(terminal(canvas).getByText('blue')).toHaveStyle({ color: 'rgb(0, 0, 187)', fontWeight: '400' })
    await expect(terminal(canvas).getByText('normal')).toHaveStyle({ color: 'rgb(129, 199, 132)' })
    await expect(canvas.getByRole('region').textContent).toBe('plain\nbold blue\nstill blue\npart of the same line\nblue\nnormal\n\n<script>literal</script>')
    await expect(canvas.getByRole('region').querySelector('script')).toBeNull()
  },
}

const retainedChunks = ['first replayed\n', '\u001b[31msecond\n', 'third', ' line\u001b[0m\n']
const retainedSteps = retainedChunks.map(text => chunk(text))
let retained: StoryOutputSource
export const RetainedHistory: StoryObj = {
  beforeEach: () => {
    retained = new StoryOutputSource()
    retainedChunks.forEach(text => retained.append(text))
  },
  render: () => <>
    <LiveTerminal source={retained} />
    <PlaybackItems steps={retainedSteps} arrived={retainedSteps.length} />
  </>,
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('region').textContent).toBe('first replayed\nsecond\nthird line\n')
    await expect(terminal(canvas).getByText('second')).toHaveStyle({ color: 'rgb(187, 0, 0)' })
    await expect(terminal(canvas).getByText('third')).toHaveStyle({ color: 'rgb(187, 0, 0)' })
    await expect(canvas.getByRole('table')).not.toHaveTextContent('Queued')
  },
}

// The logger clears each footer row with cursor-up + erase-line, then redraws it.
const footerSteps: readonly PlaybackStep<Item>[] = [
  chunk('startup\n\u001b[32mRequests: 0\nConnections: 2\u001b[0m\n'), delay(),
  chunk('\u001b[1A\u001b[2'), delay(),
  chunk('K\u001b[1A\u001b[2Knew log\n\u001b[32mRequests: 1\nConnections: 1\u001b[0m\n'), delay(),
  chunk('\u001b[1A\u001b[2K\u001b[1A\u001b[2K\u001b[32mRequests: 2\u001b[0m\n'), delay(),
  chunk('\u001b[1A\u001b[2K'), delay(), chunk('after footer\r\n'),
]
let footerScenario: Scenario
export const RewritingFooter: StoryObj = {
  beforeEach: () => { footerScenario = scenario() },
  render: () => <Example scenario={footerScenario} steps={footerSteps} />,
  play: async ({ canvas }) => {
    const output = canvas.getByRole('region')
    await arrived(canvas, 0)
    await expect(output.textContent).toBe('startup\nRequests: 0\nConnections: 2\n')
    const before = footerScenario.first.getSnapshot()
    const historyNode = output.firstElementChild
    await arrived(canvas, 2)
    await expect(output.textContent).toBe('startup\nRequests: 0\nConnections: 2\n')
    await arrived(canvas, 4)
    await expect(output.textContent).toBe('startup\nnew log\nRequests: 1\nConnections: 1\n')
    await expect(terminal(canvas).getByText('Requests: 1')).toHaveStyle({ color: 'rgb(0, 187, 0)' })
    const updated = footerScenario.first.getSnapshot()
    await expect(updated.items[0]).toBe(before.items[0])
    await expect(updated.items[1]!.id).toBe(before.items[1]!.id)
    await expect(before.items[1]!.runs.map(run => run.text).join('')).toBe('Requests: 0\n')
    await arrived(canvas, 6)
    await expect(output.textContent).toBe('startup\nnew log\nRequests: 2\n\n')
    await expect(footerScenario.first.getSnapshot().items[1]).toBe(updated.items[1])
    await arrived(canvas, 8)
    await expect(output.textContent).toBe('startup\nnew log\n\n\n')
    await arrived(canvas, 10)
    await expect(output.textContent).toBe('startup\nnew log\nafter footer\n\n')
    await expect(output.firstElementChild).toBe(historyNode)
  },
}

const editingSteps: readonly PlaybackStep<Item>[] = [
  chunk('\u001b[31mabcdef'), delay(), chunk('\rXY'), delay(), chunk('\u001b[K'), delay(),
  chunk('\u001b[2KZ'), delay(), chunk('\r\u001b[2Kabcdef\rXY\u001b[1KZ'), delay(),
  chunk('\r\nkeep\nlast'), delay(), chunk('\u001b[0A\u001b[2K\rEDIT'), delay(),
  chunk('\u001b[999A\u001b[2K\rtop'),
]
let editingScenario: Scenario
export const EditingExistingLines: StoryObj = {
  beforeEach: () => { editingScenario = scenario() },
  render: () => <Example scenario={editingScenario} steps={editingSteps} />,
  play: async ({ canvas }) => {
    const output = canvas.getByRole('region')
    await arrived(canvas, 2)
    await expect(output.textContent).toBe('XYcdef')
    await arrived(canvas, 4)
    await expect(output.textContent).toBe('XY')
    await arrived(canvas, 6)
    await expect(output.textContent).toBe('  Z')
    await arrived(canvas, 8)
    await expect(output.textContent).toBe('  Zdef')
    await arrived(canvas, 10)
    await expect(output.textContent).toBe('  Zdef\nkeep\nlast')
    await arrived(canvas, 12)
    await expect(output.textContent).toBe('  Zdef\nEDIT\nlast')
    await arrived(canvas, 14)
    await expect(output.textContent).toBe('top\nEDIT\nlast')
    await expect(terminal(canvas).getByText('top')).toHaveStyle({ color: 'rgb(187, 0, 0)' })
  },
}
