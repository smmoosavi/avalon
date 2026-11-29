import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import type { DocumentStore } from './store'

/** Run the same observable behavior against every implementation. */
export function documentStoreContract(
  name: string,
  create: () => { store: DocumentStore; close?: () => void },
): void {
  describe(name, () => {
    let store: DocumentStore
    let close: (() => void) | undefined
    beforeEach(() => {
      const fixture = create()
      store = fixture.store
      close = fixture.close
    })
    afterEach(() => close?.())

    test('missing keys, replacement, and idempotent deletion', async () => {
      expect(await store.get('missing')).toBeUndefined()
      expect(await store.list()).toEqual([])
      await store.delete('missing')
      await store.put('key', { old: true })
      await store.put('key', ['replacement'])
      expect(await store.get<string[]>('key')).toEqual(['replacement'])
      expect(await store.list()).toEqual([{ key: 'key', value: ['replacement'] }])
      await store.delete('key')
      await store.delete('key')
      expect(await store.get('key')).toBeUndefined()
      expect(await store.list()).toEqual([])
    })

    test('omitted and empty prefixes include all keys in UTF-16 order', async () => {
      const keys = ['\uE000', '😀', 'é', 'a', 'Z', 'ä', '', 'a/child', 'A']
      for (const key of keys) await store.put(key, key)
      // The astral character sorts before U+E000 in UTF-16, unlike UTF-8/code point order.
      const ordered = ['', 'A', 'Z', 'a', 'a/child', 'ä', 'é', '😀', '\uE000']
      expect((await store.list()).map(({ key }) => key)).toEqual(ordered)
      expect(await store.list('')).toEqual(await store.list())
      expect(await store.list('a')).toEqual([
        { key: 'a', value: 'a' }, { key: 'a/child', value: 'a/child' },
      ])
      expect(await store.list('absent')).toEqual([])
    })

    test('prefix matching treats SQL wildcards and backslashes literally', async () => {
      for (const key of ['p%/one', 'p_/one', 'p\\/one', 'plain', 'p%/two', 'P%/one']) {
        await store.put(key, key)
      }
      expect((await store.list('p%')).map(({ key }) => key)).toEqual(['p%/one', 'p%/two'])
      expect((await store.list('p_')).map(({ key }) => key)).toEqual(['p_/one'])
      expect((await store.list('p\\')).map(({ key }) => key)).toEqual(['p\\/one'])
      expect(await store.list('p%/one/missing')).toEqual([])
    })

    test('keys preserve quotes, control characters, and arbitrary UTF-16 strings', async () => {
      const keys = ["'; DROP TABLE documents; --", 'a\u0000b', '\ud800', '�', '"quoted"']
      for (const key of keys) await store.put(key, { key })
      for (const key of keys) {
        expect(await store.get(key)).toEqual({ key })
        expect(await store.list(key)).toEqual([{ key, value: { key } }])
      }
      await store.delete('\ud800')
      expect(await store.get('\ud800')).toBeUndefined()
      expect(await store.get('�')).toEqual({ key: '�' })
    })

    test('writes, gets, and list results are deeply detached', async () => {
      const original = { nested: { values: [1, 2] } }
      const write = store.put('key', original)
      original.nested.values.push(3)
      await write
      const result = await store.get<typeof original>('key')
      expect(result).toEqual({ nested: { values: [1, 2] } })
      result!.nested.values.push(4)
      const entries = await store.list<typeof original>()
      entries[0]!.value.nested.values.push(5)
      entries[0]!.key = 'changed'
      expect(await store.get('key')).toEqual({ nested: { values: [1, 2] } })
      expect(await store.get('changed')).toBeUndefined()
    })

    test('list captures a finite snapshot before later writes and deletes', async () => {
      await store.put('a', { version: 1 })
      await store.put('b', { version: 1 })
      const pendingSnapshot = store.list()
      await store.put('a', { version: 2 })
      await store.delete('b')
      await store.put('c', { version: 1 })
      expect(await pendingSnapshot).toEqual([
        { key: 'a', value: { version: 1 } }, { key: 'b', value: { version: 1 } },
      ])
      expect(await store.list()).toEqual([
        { key: 'a', value: { version: 2 } }, { key: 'c', value: { version: 1 } },
      ])
    })

    test('round-trips JSON scalars, arrays, and objects', async () => {
      const values = [null, true, false, 0, -2.5, '', 'hello\u0000世界', [], {},
        [null, true, { nested: ['x', 1] }], JSON.parse('{"__proto__":{"text":"😀"}}')]
      for (const [index, value] of values.entries()) {
        const key = String(index)
        await store.put(key, value)
        expect(await store.get(key)).toEqual(value)
        expect(await store.list(key)).toContainEqual({ key, value })
      }
    })

    test('uses native JSON normalization without schema validation', async () => {
      await store.put('key', {
        omitted: undefined, fn: () => 1, symbol: Symbol('omitted'),
        array: [undefined, () => 1, Symbol('null'), NaN, Infinity],
        date: new Date('2026-01-01T00:00:00.000Z'),
        custom: { toJSON: () => ({ serialized: true }) },
      })
      expect(await store.get('key')).toEqual({
        array: [null, null, null, null, null], date: '2026-01-01T00:00:00.000Z',
        custom: { serialized: true },
      })
      await store.put('key', NaN)
      expect(await store.get('key')).toBeNull()
    })

    test('failed serialization neither replaces a document nor inserts a new one', async () => {
      const cyclic: { self?: unknown } = {}
      cyclic.self = cyclic
      const invalid = [undefined, () => 1, Symbol('invalid'), 1n, { nested: 1n }, cyclic,
        { toJSON: () => undefined }, { toJSON() { throw new Error('serialization failed') } }]
      await store.put('existing', { preserved: true })
      for (const value of invalid) {
        await expect(store.put('existing', value)).rejects.toThrow()
        await expect(store.put('new', value)).rejects.toThrow()
        expect(await store.get('existing')).toEqual({ preserved: true })
        expect(await store.get('new')).toBeUndefined()
      }
      expect(await store.list()).toEqual([{ key: 'existing', value: { preserved: true } }])
    })
  })
}
