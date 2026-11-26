import { expect, test } from 'bun:test'
import { loadAccessToken } from './access'

const key = 'command-center.access-token'
const token = 'a'.repeat(64)
const previous = 'b'.repeat(64)

function setup(hash = '', saved?: string) {
  const values = new Map(saved ? [[key, saved]] : [])
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value) },
  }
  let replaced: string | undefined
  const load = () => loadAccessToken({ hash, pathname: '/app', search: '?view=test' }, storage,
    (url) => { replaced = url })
  return { load, values, replaced: () => replaced }
}

test('consumes the fragment token, replaces an old session token, and preserves unrelated URL parts', () => {
  const state = setup(`#token=${token}&section=details`, previous)
  expect(state.load()).toBe(token)
  expect(state.values.get(key)).toBe(token)
  expect(state.replaced()).toBe('/app?view=test#section=details')
})

test('uses the session token on reload and removes a token-only fragment', () => {
  expect(setup('', token).load()).toBe(token)
  const state = setup(`#token=${token}`)
  expect(state.load()).toBe(token)
  expect(state.replaced()).toBe('/app?view=test')
})

test('rejects invalid tokens without falling back to stale storage', () => {
  const state = setup('#token=invalid', previous)
  expect(state.load()).toBeNull()
  expect(state.replaced()).toBe('/app?view=test')
  expect(setup('', 'invalid').load()).toBeNull()
  expect(setup().load()).toBeNull()
})

test('still uses the supplied token when session storage is unavailable', () => {
  const blocked = {
    getItem: () => { throw new Error('Blocked') },
    setItem: () => { throw new Error('Blocked') },
  }
  const location = { hash: `#token=${token}`, pathname: '/', search: '' }
  expect(loadAccessToken(location, blocked, () => {})).toBe(token)
  expect(loadAccessToken({ ...location, hash: '' }, blocked, () => {})).toBeNull()
})
