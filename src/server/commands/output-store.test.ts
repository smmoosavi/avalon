import { expect, test } from 'bun:test'
import { MemoryOutputStore, type CommandEvent } from './output-store'

const event = (sequence: number): Extract<CommandEvent, { type: 'output' }> => ({
  type: 'output', sequence, timestamp: new Date().toISOString(), encoding: 'base64', data: 'aGk=',
})
const collect = async (source: AsyncIterable<CommandEvent>) => {
  const events: CommandEvent[] = []
  for await (const value of source) events.push(value)
  return events
}

test('reads after a sequence cursor rather than an array index, including gaps', async () => {
  const store = new MemoryOutputStore()
  for (const sequence of [10, 20, 30]) await store.append('command', event(sequence))
  expect((await collect(store.read('command', 1))).map((value) => value.sequence)).toEqual([10, 20, 30])
  expect((await collect(store.read('command', 10))).map((value) => value.sequence)).toEqual([20, 30])
  expect((await collect(store.read('command', 25))).map((value) => value.sequence)).toEqual([30])
  expect(await collect(store.read('command', 30))).toEqual([])
  expect(await collect(store.read('command', 100))).toEqual([])
  expect(await collect(store.read('other'))).toEqual([])
})

test('read snapshots exclude later appends and do not expose mutable stored events', async () => {
  const store = new MemoryOutputStore()
  const first = event(10)
  await store.append('command', first)
  first.data = 'changed'
  const snapshot = store.read('command')[Symbol.asyncIterator]()
  const value = (await snapshot.next()).value!
  expect(value.data).toBe('aGk=')
  value.data = 'changed again'
  await store.append('command', event(20))
  expect((await snapshot.next()).done).toBe(true)
  expect((await collect(store.read('command'))).map((value) => value.type === 'output' ? value.data : undefined)).toEqual(['aGk=', 'aGk='])
})
