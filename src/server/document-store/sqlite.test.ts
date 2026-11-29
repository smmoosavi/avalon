import { expect, test } from 'bun:test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { documentStoreContract } from './contract'
import { SQLiteDocumentStore } from './sqlite'

documentStoreContract('SQLiteDocumentStore', () => {
  const store = new SQLiteDocumentStore(':memory:')
  return { store, close: () => store.close() }
})

test('SQLite persists replacements and deletions across close and reopen', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'document-store-'))
  const path = join(directory, 'documents.sqlite')
  let store: SQLiteDocumentStore | undefined
  try {
    store = new SQLiteDocumentStore(path)
    await store.put('config', { version: 1 })
    await store.put('config', { version: 2, nested: [null, true] })
    await store.put('removed', 'old')
    await store.delete('removed')
    await store.put('null', null)
    await store.put('odd\u0000\ud800', { text: '世界' })
    await expect(store.put('config', { invalid: 1n })).rejects.toThrow()
    store.close()

    store = new SQLiteDocumentStore(path)
    expect(await store.get('config')).toEqual({ version: 2, nested: [null, true] })
    expect(await store.get('removed')).toBeUndefined()
    expect(await store.get('null')).toBeNull()
    expect(await store.list()).toEqual([
      { key: 'config', value: { version: 2, nested: [null, true] } },
      { key: 'null', value: null },
      { key: 'odd\u0000\ud800', value: { text: '世界' } },
    ])
    await store.put('config', { version: 3 })
    store.close()

    store = new SQLiteDocumentStore(path)
    expect(await store.get('config')).toEqual({ version: 3 })
  } finally {
    store?.close()
    rmSync(directory, { recursive: true, force: true })
  }
})

test('SQLite close is idempotent and all subsequent operations reject', async () => {
  const store = new SQLiteDocumentStore(':memory:')
  await store.put('key', 'value')
  const snapshot = store.list()
  store.close()
  store.close()
  expect(await snapshot).toEqual([{ key: 'key', value: 'value' }])
  await expect(store.get('key')).rejects.toThrow('Document store is closed')
  await expect(store.put('key', 'new')).rejects.toThrow('Document store is closed')
  await expect(store.delete('key')).rejects.toThrow('Document store is closed')
  await expect(store.list()).rejects.toThrow('Document store is closed')
})

test('SQLite connections own independent lifecycles and observe committed writes', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'document-store-'))
  const path = join(directory, 'documents.sqlite')
  let first: SQLiteDocumentStore | undefined
  let second: SQLiteDocumentStore | undefined
  try {
    first = new SQLiteDocumentStore(path)
    second = new SQLiteDocumentStore(path)
    await first.put('key', { writer: 1 })
    expect(await second.get('key')).toEqual({ writer: 1 })
    const snapshot = second.list()
    await first.put('key', { writer: 2 })
    expect(await snapshot).toEqual([{ key: 'key', value: { writer: 1 } }])
    expect(await second.get('key')).toEqual({ writer: 2 })
    first.close()
    await second.delete('key')
    expect(await second.list()).toEqual([])
  } finally {
    first?.close()
    second?.close()
    rmSync(directory, { recursive: true, force: true })
  }
})
