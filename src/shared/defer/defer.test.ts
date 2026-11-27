import { expect, test } from 'bun:test'
import { defer } from './index'

test('resolves a typed value through the deferred promise', async () => {
  const result = defer<number>()
  result.resolve(42)
  await expect(result.promise).resolves.toBe(42)
})

test('supports void resolution and promise adoption', async () => {
  const ready = defer()
  ready.resolve()
  await ready.promise
  const result = defer<string>()
  result.resolve(Promise.resolve('ready'))
  await expect(result.promise).resolves.toBe('ready')
})

test('rejects through the deferred promise', async () => {
  const result = defer()
  result.reject(new Error('failed'))
  await expect(result.promise).rejects.toThrow('failed')
})
