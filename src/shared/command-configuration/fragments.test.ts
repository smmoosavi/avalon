import { expect, test } from 'bun:test'
import { validateCommandFile } from './validation'

const viewer = { type: 'viewer', kind: 'command', options: { commandId: 'api' }, wrap: [{ type: 'panel' }] }
const stack = (...contents: unknown[]) => ({
  type: 'stack', options: { direction: 'vertical' }, items: contents.map(content => ({ size: '1fr', content })),
})
const grid = (content: unknown, column = 1) => ({
  type: 'grid', options: { columns: ['1fr'], rows: ['1fr'] }, items: [{ row: 1, column, content }],
})
const tabs = (...contents: unknown[]) => ({
  type: 'tabs', options: { orientation: 'horizontal', label: 'Tools' },
  items: contents.map(content => ({ id: 'tab', label: 'API', content })),
})
const ref = (ref: string) => ({ ref })
const root = (fragments: unknown, ...contents: unknown[]) => ({ id: 'root', height: 300, ...stack(...contents), fragments })
function validate(layout: unknown) {
  return validateCommandFile({ version: 1, id: 'board', commands: { api: { run: { shell: 'echo' } } }, layout }, 'board')
}
function valid(layout: unknown) {
  const result = validate(layout)
  if (!result.ok) throw new Error(JSON.stringify(result.errors))
  return result.value.layout
}
function invalid(layout: unknown) {
  const result = validate(layout)
  if (result.ok) throw new Error('Expected invalid layout')
  return result.errors[0]
}

test('nested forward references resolve to the same ordinary tree as inline nodes', () => {
  const layout = root({ group: grid(ref('tools')), tools: tabs(ref('api')), api: viewer }, ref('group'))
  const original = structuredClone(layout)
  const inline = { id: 'root', height: 300, ...stack({
    id: 'group', ...grid({ id: 'tools', ...tabs({ id: 'api', ...viewer }) }),
  }) }
  expect(valid(layout)).toEqual(valid(inline))
  expect(layout).toEqual(original)
})

test('only reachable alternatives place a fragment, with both original paths on reuse', () => {
  const fragments = { wide: stack(ref('api')), compact: tabs(ref('api')), api: viewer }
  for (const name of ['wide', 'compact']) {
    expect(valid(root(fragments, ref(name)))).toMatchObject({ items: [{ content: { id: name } }] })
  }
  expect(invalid(root(fragments, ref('wide'), ref('compact')))).toMatchObject({
    code: 'reference', path: ['layout', 'fragments', 'compact', 'items', 0, 'content', 'ref'],
    message: expect.stringContaining('layout.fragments.wide.items[0].content.ref'),
  })
  expect(invalid(root(fragments, ref('wide'), ref('wide'))).message).toContain('layout.items[0].content.ref')
})

test('references are exact content objects and declarations cannot override identity or root fields', () => {
  expect(invalid(root({ api: { ...viewer, id: 'api' } })).path).toEqual(['layout', 'fragments', 'api', 'id'])
  for (const layout of [
    { ...ref('api'), fragments: { api: viewer } }, root([]), root({ Bad: viewer }),
    root({ api: { ...viewer, height: 1 } }), root({ api: { ...viewer, fragments: {} } }),
    root({ api: ref('api') }), root({}, { ...viewer, id: 'a', fragments: {} }),
    root({}, viewer), root({ api: viewer }, ref('Bad')),
    ...[{ id: 'a' }, { wrap: [] }, { size: '1fr' }, { options: {} }, { type: 'viewer' }]
      .map(extra => root({ api: viewer }, { ...ref('api'), ...extra })),
  ]) expect(invalid(layout).code).toBe('schema')
})

test('unused groups reserve inline IDs and validate tab IDs and grid placement', () => {
  for (const layout of [
    root({ root: viewer }), root({ api: viewer }, { id: 'api', ...viewer }),
    root({ group: stack({ id: 'api', ...viewer }), api: viewer }),
    root({ one: stack({ id: 'api', ...viewer }), two: stack({ id: 'api', ...viewer }) }),
  ]) expect(invalid(layout).message).toContain('Duplicate layout node ID')
  expect(invalid(root({ group: tabs(ref('api'), ref('api')), api: viewer })).path)
    .toEqual(['layout', 'fragments', 'group', 'items', 1, 'id'])
  expect(invalid(root({ group: grid(ref('api'), 2), api: viewer }))).toMatchObject({
    code: 'geometry', path: ['layout', 'fragments', 'group', 'items', 0, 'column'],
  })
})

test('unknown references and cycles fail even in disconnected inline children', () => {
  expect(invalid(root({}, ref('constructor'))).path).toEqual(['layout', 'items', 0, 'content', 'ref'])
  expect(invalid(root({ a: stack(ref('missing')) })).message).toContain('Unknown fragment "missing"')
  expect(invalid(root({ a: stack(ref('a')) })).message).toContain('a → a')
  expect(invalid(root({ a: stack({ id: 'nested', ...tabs(ref('b')) }), b: grid(ref('a')) }))).toMatchObject({
    code: 'reference', path: ['layout', 'fragments', 'b', 'items', 0, 'content', 'ref'],
    message: expect.stringContaining('a → b → a'),
  })
})

test('long disconnected chains validate iteratively and only reachable depth is bounded', () => {
  const chain = Object.fromEntries(Array.from({ length: 1900 }, (_, i) => ['n' + i, stack(ref('n' + (i + 1)))]))
  const fragments = { ...chain, n1900: viewer }
  expect(valid(root(fragments))).toMatchObject({ items: [] })
  expect(invalid(root(fragments, ref('n0')))).toMatchObject({ code: 'limit', path: expect.arrayContaining(['fragments']) })
  expect(invalid(root({ ...chain, n1900: stack(ref('n0')) })).code).toBe('reference')
})

test('resolved value budget includes default spans on reachable grid items', () => {
  const large = {
    ...grid(null),
    items: Array.from({ length: 1900 }, (_, i) => ({
      row: 1, column: 1, content: { id: 'v' + i, type: 'viewer', kind: 'command', options: { commandId: 'api' } },
    })),
  }
  expect(valid(root({ large }))).toMatchObject({ items: [] })
  expect(invalid(root({ large }, ref('large')))).toMatchObject({ code: 'limit', path: expect.arrayContaining(['large']) })
})
