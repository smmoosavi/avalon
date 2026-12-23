import { createWire, useFn, useWire, type Wire } from '@forminator/react-wire'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useCallback, useLayoutEffect } from 'react'
import { expect } from 'storybook/test'
import { defer, type Defer } from '../defer'

const meta = { title: 'Terminal/ReactWireFunctions' } satisfies Meta
export default meta

interface Fns { request(value: string, completion?: Defer<string>): void }
let root: Wire<number, Fns>
let linked: Wire<number, Fns>
let failure: Error | undefined
const inputs: string[] = []
const observed: { value: string; completion?: Defer<string> }[] = []
function Example() {
  const wire = useWire(root, 0)
  useLayoutEffect(() => { linked = wire }, [wire])
  useFn(root, 'request', useCallback((value: string, completion?: Defer<string>) => {
    inputs.push(value)
    if (failure) completion?.reject(failure)
    else completion?.resolve(value)
  }, []))
  // Additional listeners observe the same dispatch without owning its completion.
  useFn(root, 'request', useCallback((value: string, completion?: Defer<string>) => {
    observed.push({ value, completion })
  }, []))
  return <p>Optional deferred completion through a wire uplink with multiple listeners.</p>
}

export const DeferredCompletion: StoryObj = {
  beforeEach: () => {
    root = createWire<number, Fns>(0)
    failure = undefined
    inputs.length = 0
    observed.length = 0
  },
  render: () => <Example />,
  play: async () => {
    const completion = defer<string>()
    await expect(root.fns.request('001027\n', completion)).toBeUndefined()
    await expect(completion.promise).resolves.toBe('001027\n')
    await expect(observed[0]?.completion).toBe(completion)
    const linkedCompletion = defer<string>()
    linked.fns.request('no newline', linkedCompletion)
    await expect(linkedCompletion.promise).resolves.toBe('no newline')
    await expect(observed[1]?.completion).toBe(linkedCompletion)
    linked.fns.request('without completion')
    await expect(observed[2]).toEqual({ value: 'without completion', completion: undefined })
    await expect(inputs).toEqual(['001027\n', 'no newline', 'without completion'])
    failure = new Error('Rejected through uplink')
    const rejected = defer<string>()
    linked.fns.request('', rejected)
    await expect(rejected.promise).rejects.toBe(failure)
    await expect(observed).toHaveLength(4)
  },
}
