import { useWire } from '@forminator/react-wire'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { StrictMode, useLayoutEffect, useState } from 'react'
import { expect, userEvent, waitFor } from 'storybook/test'
import {
  LiveTerminalLogic, LiveTerminalCollector, LiveTerminalControl, LiveTerminalViewer,
  useLiveTerminalWire, type LiveTerminalWire, type ReadonlyLiveTerminalWire, type LiveTerminalSnapshot, type TerminalViewFns,
} from './index'
import { defer, type Defer } from '../defer'
import { StoryOutputSource } from './story-source'

const meta = { title: 'Terminal/TerminalViewFns' } satisfies Meta
export default meta

class FakeController implements TerminalViewFns {
  calls: { action: string; data?: string }[] = []
  source = new StoryOutputSource('Ready\n')
  failure?: Error
  release?: () => void
  run(completion?: Defer<void>) {
    this.calls.push({ action: 'run' })
    if (this.failure) { completion?.reject(this.failure); return }
    this.release = () => completion?.resolve()
  }
  stop(completion?: Defer<void>) {
    this.calls.push({ action: 'stop' })
    if (this.failure) completion?.reject(this.failure)
    else completion?.resolve()
  }
  write(data: string, completion?: Defer<void>) {
    // Test instrumentation only; production controllers must not persist input.
    this.calls.push({ action: 'write', data })
    if (this.failure) completion?.reject(this.failure)
    else completion?.resolve()
  }
}

let context: FakeController
let explicit: FakeController
let external: LiveTerminalWire
let replacementController: FakeController
const captured: ReadonlyLiveTerminalWire[] = []
const payload = '001027\n'

function Actions({ wire$, name }: { wire$?: ReadonlyLiveTerminalWire; name: string }) {
  const wire = useLiveTerminalWire(wire$)
  const [result, setResult] = useState('')
  if (!wire$) captured.push(wire)
  const dispatch = async (action: 'run' | 'stop' | 'write') => {
    try {
      const completion = defer()
      if (action === 'write') wire.fns.write(payload, completion)
      else wire.fns[action](completion)
      await completion.promise
      setResult(`${action} resolved`)
    } catch (error) {
      setResult((error as Error).message)
    }
  }
  return <section aria-label={name}>
    <button onClick={() => dispatch('run')}>Run</button>
    <button onClick={() => dispatch('stop')}>Stop</button>
    <button onClick={() => dispatch('write')}>Write sample input</button>
    <output aria-label={`${name} result`}>{result}</output>
  </section>
}

function Example() {
  const primary = useWire<LiveTerminalSnapshot, TerminalViewFns>(null, { items: [], state: 'active' })
  useLayoutEffect(() => { external = primary }, [primary])
  const replacement = useWire<LiveTerminalSnapshot, TerminalViewFns>(null, { items: [], state: 'active' })
  const [switched, setSwitched] = useState(false)
  const wire = switched ? replacement : primary
  const [mounted, setMounted] = useState(true)
  const [render, rerender] = useState(0)
  return <StrictMode>
    <button onClick={() => rerender(render + 1)}>Rerender {render}</button>
    <button onClick={() => setSwitched(true)}>Switch explicit owner</button>
    <button onClick={() => setMounted(false)}>Unmount terminal</button>
    {mounted && <LiveTerminalControl>
      <LiveTerminalLogic fns={context} />
      <LiveTerminalLogic wire$={primary} fns={explicit} />
      <LiveTerminalLogic wire$={replacement} fns={replacementController} />
      <LiveTerminalCollector source={context.source} />
      <LiveTerminalViewer label="Context output" />
      <Actions name="Context actions" />
      <Actions name="Explicit actions" wire$={wire} />
      <LiveTerminalControl wire$={wire}>
        <Actions name="Shared actions" />
      </LiveTerminalControl>
    </LiveTerminalControl>}
  </StrictMode>
}

export const ControllerDispatch: StoryObj = {
  beforeEach: () => {
    context = new FakeController()
    explicit = new FakeController()
    replacementController = new FakeController()
    captured.length = 0
  },
  render: () => <Example />,
  play: async ({ canvas }) => {
    const contextActions = canvas.getByRole('region', { name: 'Context actions' })
    const explicitActions = canvas.getByRole('region', { name: 'Explicit actions' })
    const button = (container: HTMLElement, name: string) => Array.from(container.querySelectorAll('button')).find(b => b.textContent === name)!
    const owned = captured[0]!
    const ownedFns = owned.fns
    await userEvent.click(button(contextActions, 'Run'))
    await expect(context.calls).toEqual([{ action: 'run' }])
    await expect(canvas.getByLabelText('Context actions result')).toHaveTextContent('')
    context.release!()
    await waitFor(() => expect(canvas.getByLabelText('Context actions result')).toHaveTextContent('run resolved'))
    await userEvent.click(button(contextActions, 'Stop'))
    await userEvent.click(button(contextActions, 'Write sample input'))
    await expect(context.calls).toEqual([{ action: 'run' }, { action: 'stop' }, { action: 'write', data: payload }])
    await expect(explicit.calls).toEqual([])

    // Output snapshots and parent rerenders must preserve the bound wire/functions.
    for (let i = 0; i < 20; i++) context.source.append(`line ${i}\n`)
    await waitFor(() => expect(canvas.getByRole('region', { name: 'Context output' })).toHaveTextContent('line 19'))
    await userEvent.click(canvas.getByRole('button', { name: 'Rerender 0' }))
    await expect(captured.filter(w => w !== external).every(w => w === owned)).toBe(true)
    await expect(owned.fns).toBe(ownedFns)
    await userEvent.click(button(contextActions, 'Write sample input'))
    await expect(context.calls.at(-1)).toEqual({ action: 'write', data: '001027\n' })

    await userEvent.click(button(explicitActions, 'Run'))
    await expect(explicit.calls).toEqual([{ action: 'run' }])
    explicit.release!()
    await waitFor(() => expect(canvas.getByLabelText('Explicit actions result')).toHaveTextContent('run resolved'))
    await userEvent.click(button(explicitActions, 'Stop'))
    await userEvent.click(button(explicitActions, 'Write sample input'))
    await expect(explicit.calls).toEqual([{ action: 'run' }, { action: 'stop' }, { action: 'write', data: payload }])
    // A nested control sharing a supplied wire keeps its original owner.
    await userEvent.click(button(canvas.getByRole('region', { name: 'Shared actions' }), 'Stop'))
    await expect(explicit.calls.at(-1)).toEqual({ action: 'stop' })

    await userEvent.click(canvas.getByRole('button', { name: 'Switch explicit owner' }))
    await userEvent.click(button(explicitActions, 'Write sample input'))
    await expect(replacementController.calls).toEqual([{ action: 'write', data: payload }])
    await expect(explicit.calls).toHaveLength(4)

    owned.fns.stop()
    external.fns.write('001027')
    await expect(context.calls.at(-1)).toEqual({ action: 'stop' })
    await expect(explicit.calls.at(-1)).toEqual({ action: 'write', data: '001027' })

    // Completion is opt-in; each supplied deferred receives the original error.
    const error = new Error('Controller rejected')
    context.failure = error
    explicit.failure = error
    for (const wire of [owned, external]) {
      for (const action of ['run', 'stop', 'write'] as const) {
        const completion = defer()
        if (action === 'write') wire.fns.write(payload, completion)
        else wire.fns[action](completion)
        await expect(completion.promise).rejects.toBe(error)
      }
    }
    await userEvent.click(button(contextActions, 'Stop'))
    await expect(canvas.getByLabelText('Context actions result')).toHaveTextContent(error.message)
    const stopCounts = [context, explicit, replacementController].map(c => c.calls.filter(call => call.action === 'stop').length)
    await userEvent.click(canvas.getByRole('button', { name: 'Unmount terminal' }))
    await expect(context.source.listeners.size).toBe(0)
    await expect([context, explicit, replacementController].map(c => c.calls.filter(call => call.action === 'stop').length)).toEqual(stopCounts)
  },
}

let firstLogic: FakeController
let secondLogic: FakeController
let replaceableWire: LiveTerminalWire
let movedLogicWire: LiveTerminalWire
function ReplaceableExample() {
  const wire = useWire<LiveTerminalSnapshot, TerminalViewFns>(null, () => firstLogic.source.getSnapshot())
  const target = useWire<LiveTerminalSnapshot, TerminalViewFns>(null, { items: [], state: 'active' })
  useLayoutEffect(() => {
    replaceableWire = wire
    movedLogicWire = target
  }, [wire, target])
  const [moved, setMoved] = useState(false)
  const [second, setSecond] = useState(false)
  const [attached, setAttached] = useState(true)
  return <StrictMode><LiveTerminalControl wire$={wire}>
    {attached && <LiveTerminalLogic wire$={moved ? target : undefined} fns={second ? secondLogic : firstLogic} />}
    <LiveTerminalCollector source={firstLogic.source} />
    <LiveTerminalViewer />
    <Actions name="Replaceable actions" />
    <button onClick={() => setSecond(true)}>Replace logic</button>
    <button onClick={() => setMoved(true)}>Move logic wire</button>
    <button onClick={() => setAttached(false)}>Detach logic</button>
  </LiveTerminalControl></StrictMode>
}

export const ReplaceLogicOnSameWire: StoryObj = {
  beforeEach: () => {
    firstLogic = new FakeController()
    secondLogic = new FakeController()
  },
  render: () => <ReplaceableExample />,
  play: async ({ canvas }) => {
    const wire = replaceableWire
    const fns = wire.fns
    const launch = defer()
    wire.fns.run(launch)
    const completeOldLaunch = firstLogic.release!
    const retained = wire.getValue()
    await userEvent.click(canvas.getByRole('button', { name: 'Replace logic' }))
    await expect(replaceableWire).toBe(wire)
    await expect(wire.fns).toBe(fns)
    await expect(wire.getValue()).toBe(retained)
    // Replacement does not cancel or take ownership of an already-dispatched action.
    completeOldLaunch()
    await expect(launch.promise).resolves.toBeUndefined()
    await userEvent.click(canvas.getByRole('button', { name: 'Write sample input' }))
    await userEvent.click(canvas.getByRole('button', { name: 'Stop' }))
    const nextLaunch = defer()
    wire.fns.run(nextLaunch)
    secondLogic.release!()
    await expect(nextLaunch.promise).resolves.toBeUndefined()
    await expect(firstLogic.calls).toEqual([{ action: 'run' }])
    await expect(secondLogic.calls).toEqual([{ action: 'write', data: payload }, { action: 'stop' }, { action: 'run' }])
    firstLogic.source.append('Still collecting\n')
    await waitFor(() => expect(canvas.getByRole('region', { name: 'Terminal output' })).toHaveTextContent('Still collecting'))
    await userEvent.click(canvas.getByRole('button', { name: 'Move logic wire' }))
    wire.fns.write('old wire')
    await expect(secondLogic.calls).toHaveLength(3)
    const movedWrite = defer()
    movedLogicWire.fns.write(payload, movedWrite)
    await expect(movedWrite.promise).resolves.toBeUndefined()
    await expect(secondLogic.calls.at(-1)).toEqual({ action: 'write', data: payload })
    await userEvent.click(canvas.getByRole('button', { name: 'Detach logic' }))
    movedLogicWire.fns.write('detached')
    await expect(secondLogic.calls).toHaveLength(4)
    await expect(firstLogic.calls).toHaveLength(1)
    await expect(firstLogic.source.listeners.size).toBe(1)
    firstLogic.source.append('After logic cleanup\n')
    await waitFor(() => expect(canvas.getByRole('region', { name: 'Terminal output' })).toHaveTextContent('After logic cleanup'))
  },
}
