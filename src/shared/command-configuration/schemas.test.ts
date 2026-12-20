import { describe, expect, test } from 'bun:test'
import type { Layout } from '../command-layout/types'
import { validateCommandFile, validateConfig, MAX_DEPTH, MAX_NODES } from './validation'

const command = (run: unknown = { executable: 'pnpm' }) => ({ run })
const file = (extra: object = {}) => ({ version: 1, id: 'checks', commands: { test: command() }, ...extra })
const viewer = (id = 'panel', commandId = 'test') => ({ type: 'viewer', id, kind: 'command', options: { commandId } } as const)
function valid(value: unknown) {
  const result = validateCommandFile(value, 'checks.commands.toml')
  if (!result.ok) throw new Error(JSON.stringify(result.errors))
  return result.value
}
function invalid(value: unknown, path?: (string | number)[]) {
  const result = validateCommandFile(value, 'checks.commands.toml')
  expect(result.ok).toBe(false)
  if (result.ok) throw new Error('Expected failure')
  expect(result.errors.every(error => error.filename === 'checks.commands.toml')).toBe(true)
  if (path) expect(result.errors.some(error => JSON.stringify(error.path) === JSON.stringify(path))).toBe(true)
  return result.errors
}

describe('command definition schemas', () => {
  test('normalizes titles, args, input secrecy, preserving declaration order', () => {
    const result = valid(file({ commands: {
      zebra: { ...command(), inputs: { code: { label: 'Code' } } },
      alpha: { title: 'Alpha', run: { script: 'scripts/task.sh', interpreter: '/bin/sh' } },
      shell: command({ shell: 'printf "$CODE"' }),
    } }))
    expect(result.title).toBe('checks')
    expect(Object.keys(result.commands)).toEqual(['zebra', 'alpha', 'shell'])
    expect(result.commands.zebra.title).toBe('zebra')
    expect(result.commands.zebra.run).toEqual({ executable: 'pnpm', args: [] })
    expect(result.commands.alpha.run).toEqual({ script: 'scripts/task.sh', interpreter: '/bin/sh', args: [] })
    expect(result.commands.shell.run).toEqual({ shell: 'printf "$CODE"' })
    expect(result.commands.zebra.inputs?.code.secret).toBe(false)
  })
  test('accepts all run forms, references and path bases without resolution', () => {
    const result = valid(file({ cwd: '~/work/project', commands: { test: {
      cwd: '../api', inputs: { code: { label: 'Code', secret: true } },
      env: { CODE: { input: 'code' }, EMPTY: '', LITERAL: '001' },
      run: { executable: './tool', args: ['--code', { input: 'code' }, ''] },
    } } }))
    expect(result.cwd).toBe('~/work/project')
    expect(result.commands.test.cwd).toBe('../api')
  })
  test.each([true, false])('accepts a boolean sudo setting (%s)', sudo => {
    const result = valid(file({ commands: { test: { sudo, run: { executable: 'id' } } } }))
    expect(result.commands.test.sudo).toBe(sudo)
  })
  test('root and sudo can be disabled independently but cannot both be enabled', () => {
    const config = (root: unknown, sudo: boolean) => file({ commands: { test: { ...command(), root, sudo } } })
    expect(valid(config(true, false)).commands.test.root).toBe(true)
    expect(valid(config(false, true)).commands.test.root).toBe(false)
    invalid(config(true, true), ['commands', 'test', 'root'])
    invalid(config('true', false), ['commands', 'test', 'root'])
    invalid(file({ commands: { test: { ...command(), root: true, env: { PATH: 'bin' } } } }), ['commands', 'test', 'env'])
  })
  test.each([
    {}, file({ version: 2 }), file({ version: '1' }), file({ commands: {} }),
    file({ id: 'Bad' }), file({ commands: { 'bad.id': command() } }),
    file({ trigger: 'startup' }), file({ commands: { test: { ...command(), unknown: true } } }),
    file({ commands: { test: command({ executable: 'x', shell: 'x' }) } }),
    file({ commands: { test: command({ script: 'x' }) } }),
    file({ commands: { test: command({ shell: 'x', args: [] }) } }),
    file({ commands: { test: command({ executable: '' }) } }),
    file({ commands: { test: command({ executable: 'x', args: [1] }) } }),
    file({ commands: { test: { ...command(), inputs: { code: { label: 'Code', default: '123' } } } } }),
    file({ commands: { test: { ...command(), inputs: { code: { label: 'Code', secret: 'true' } } } } }),
    file({ commands: { test: { ...command(), env: { NUMBER: 1 } } } }),
    file({ commands: { test: { ...command(), env: { BOOL: false } } } }),
    file({ commands: { test: { ...command(), sudo: 'askpass' } } }),
    file({ commands: { test: { ...command(), sudo: 'true' } } }),
  ])('rejects malformed, unsupported and unknown fields %#', value => { invalid(value) })
  test.each(['/absolute', '~/home', '../other'])('preserves command cwd %s for resolution', cwd => {
    expect(valid(file({ commands: { test: { ...command(), cwd } } })).commands.test.cwd).toBe(cwd)
  })
  test.each(['', 'x\0'])('rejects invalid command cwd %#', cwd => {
    invalid(file({ commands: { test: { ...command(), cwd } } }), ['commands', 'test', 'cwd'])
  })
  test.each(['/absolute', '~/home', '~user/home'])('rejects absolute/home script %s', path => {
    invalid(file({ commands: { test: command({ script: path, interpreter: 'sh' }) } }))
  })
  test.each([
    { executable: 'x\0y' }, { shell: 'x\0y' }, { script: 'x\0y', interpreter: 'sh' },
    { script: 'x', interpreter: 's\0h' }, { executable: 'x', args: ['\0'] },
  ])('rejects NUL launch data %#', run => { invalid(file({ commands: { test: command(run) } })) })
  test('rejects NUL paths/env and missing input references with paths', () => {
    invalid(file({ cwd: 'x\0' }), ['cwd'])
    invalid(file({ commands: { test: { ...command(), env: { CODE: '\0' } } } }), ['commands', 'test', 'env', 'CODE'])
    invalid(file({ commands: { test: command({ executable: 'x', args: [{ input: 'missing' }] }) } }), ['commands', 'test', 'run', 'args', 0])
    invalid(file({ commands: { test: { ...command(), env: { CODE: { input: 'missing' } } } } }), ['commands', 'test', 'env', 'CODE'])
  })
  test.each(['BAD-NAME', '', '1ABC', 'SUDO_ASKPASS'])('rejects invalid/reserved environment name %s', name => {
    invalid(file({ commands: { test: { ...command(), env: { [name]: 'value' } } } }), ['commands', 'test', 'env', name])
  })
  test('rejects invalid input IDs', () => { invalid(file({ commands: { test: { ...command(), inputs: { Bad: { label: 'Bad' } } } } })) })
})

describe('recursive command layouts', () => {
  test('rejects invalid layout heights and height on nested nodes', () => {
    for (const height of [-1, '2', '1vh', '0fr', '-10px', null]) {
      invalid(file({ layout: { root: viewer(), height } }), ['layout', 'height'])
    }
    invalid(file({ layout: { root: {
      type: 'stack', id: 'root', options: { direction: 'vertical' },
      items: [{ size: '1fr', content: { ...viewer(), height: 1 } }],
    } } }))
  })
  test('validates renderer-compatible wrappers, grids, stacks and tabs with defaults', () => {
    const result = valid(file({ layout: { root: { type: 'grid', id: 'root', wrap: [{ type: 'withTitle', options: { title: 'Title' } }, { type: 'panel' }],
      options: { columns: ['0px', '100%', '.5fr'], rows: ['1fr'] }, items: [{ column: 1, row: 1, content: {
        type: 'tabs', id: 'tabs', options: { label: 'Commands', orientation: 'vertical' }, items: [{ id: 'first', label: 'First', content: {
          type: 'stack', id: 'stack', options: { direction: 'horizontal' }, items: [{ size: '1fr', content: viewer() }],
        } }],
      } }],
    } } }))
    const rendererLayout: Layout | undefined = result.layout
    expect(rendererLayout?.type).toBe('grid')
    if (result.layout?.type !== 'grid') throw new Error('Expected grid')
    expect(result.layout.options.gap).toBe(8)
    expect(result.layout.items[0].columnSpan).toBe(1)
    expect(result.layout.items[0].rowSpan).toBe(1)
  })
  test.each(['0fr', '-1px', '1em', 'auto', 'NaNpx', 'Infinityfr', '1e3px'])('rejects invalid size %s', size => {
    invalid(file({ layout: { root: { type: 'stack', id: 'root', options: { direction: 'horizontal' }, items: [{ size, content: viewer() }] } } }))
  })
  test.each([-1, Infinity, NaN, '8'])('rejects invalid gap %s', gap => {
    invalid(file({ layout: { root: { type: 'stack', id: 'root', options: { direction: 'horizontal', gap }, items: [] } } }))
  })
  test.each([
    {}, { fileId: 'tasks' }, { projectId: 'site', commandId: 'test' },
    { commandId: 'Bad' }, { fileId: 'bad.id', commandId: 'test' },
    { projectId: 42, fileId: 'tasks', commandId: 'test' }, { commandId: 'test', extra: true },
  ])('rejects malformed viewer references %#', options => {
    invalid(file({ layout: { root: { ...viewer(), options } } }))
  })
  test('accepts a layout alone and defers command lookup', () => {
    const layout = viewer('panel', 'missing')
    expect(valid({ version: 1, id: 'board', layout: { root: layout } })).toMatchObject({ commands: {}, layout })
    expect(valid(file({ layout: { root: layout } })).layout).toEqual(layout)
    expect(valid(file()).layout).toBeUndefined()
    invalid({ version: 1, id: 'empty' })
  })
  test('rejects duplicate nodes/tabs, wrappers and viewer kinds', () => {
    invalid(file({ layout: { root: { ...viewer(), kind: 'filler' } } }))
    invalid(file({ layout: { root: { ...viewer(), wrap: [{ type: 'panel', options: {} }] } } }))
    invalid(file({ layout: { root: { type: 'tabs', id: 'tabs', options: { label: 'Tabs', orientation: 'horizontal' }, items: [
      { id: 'tab', label: 'A', content: viewer() }, { id: 'tab', label: 'B', content: viewer() },
    ] } } }), ['layout', 'root', 'items', 1, 'id'])
  })
  test.each([
    { column: 0, row: 1 }, { column: 1.5, row: 1 }, { column: 2, row: 1 },
    { column: 1, row: 2 }, { column: 1, row: 1, columnSpan: 2 },
    { column: 1, row: 1, rowSpan: 2 }, { column: 1, row: 1, rowSpan: 0 },
  ])('rejects invalid grid placement %#', placement => {
    invalid(file({ layout: { root: { type: 'grid', id: 'grid', options: { columns: ['1fr'], rows: ['1fr'] }, items: [{ ...placement, content: viewer() }] } } }))
  })
})

describe('config and untrusted values', () => {
  test('config supports empty and external project maps', () => {
    expect(validateConfig({ version: 1 }, 'config.toml')).toEqual({ ok: true, value: { version: 1, projects: {} } })
    expect(validateConfig({ version: 1, projects: { site: { path: '~/work/site' } } }, 'config.toml').ok).toBe(true)
  })
  test.each([
    { version: 2 }, { version: 1, unknown: true }, { version: 1, projects: { Bad: { path: 'site' } } },
    { version: 1, projects: { site: { path: '' } } }, { version: 1, projects: { site: { path: 'site', cwd: '.' } } },
  ])('rejects invalid config %#', value => expect(validateConfig(value, 'config.toml').ok).toBe(false))
  test('rejects non-JSON, cycles and depth/node excess before schema traversal', () => {
    invalid(new Date())
    invalid({ ...file(), extra: undefined })
    const cyclic: unknown[] = []; cyclic.push(cyclic); invalid(cyclic)
    let deep: unknown = null
    for (let i = 0; i <= MAX_DEPTH; i++) deep = [deep]
    expect(invalid(deep)[0].code).toBe('limit')
    expect(invalid(Array(MAX_NODES + 1).fill(null))[0].code).toBe('limit')
  })
})

test('requires complete IDs, names and track tokens including trailing newlines', () => {
  invalid(file({ id: 'checks\n' }))
  invalid(file({ commands: { test: { ...command(), env: { 'CODE\n': 'x' } } } }))
  invalid(file({ layout: { root: { type: 'stack', id: 'root', options: { direction: 'horizontal' }, items: [{ size: '1fr\n', content: viewer() }] } } }))
})

test('validation does not mutate caller-owned values while applying defaults', () => {
  const value = file({ commands: { test: { ...command(), inputs: { code: { label: 'Code' } } } } })
  const original = JSON.stringify(value)
  valid(value)
  expect(JSON.stringify(value)).toBe(original)
})

test('grid tracks are explicit and overlaps follow renderer painting order', () => {
  for (const options of [{ columns: [], rows: ['1fr'] }, { columns: ['1fr'], rows: [] }]) {
    invalid(file({ layout: { root: { type: 'grid', id: 'root', options, items: [] } } }))
  }
  valid(file({ layout: { root: { type: 'grid', id: 'root', options: { columns: ['1fr'], rows: ['1fr'] }, items: [
    { column: 1, row: 1, content: viewer('first') },
    { column: 1, row: 1, content: viewer('second') },
  ] } } }))
})

test('record fields require mappings and accept empty mappings where permitted', () => {
  expect(validateConfig({ version: 1, projects: [] }, 'config.toml').ok).toBe(false)
  expect(validateConfig({ version: 1, projects: {} }, 'config.toml').ok).toBe(true)
  invalid(file({ commands: [] }))
  for (const field of ['inputs', 'env']) {
    invalid(file({ commands: { test: { ...command(), [field]: [] } } }))
    valid(file({ commands: { test: { ...command(), [field]: {} } } }))
  }
})

test('discriminated union diagnostics describe only the selected branch', () => {
  const errors = invalid(file({ layout: { root: { ...viewer(), unexpected: true } } }))
  expect(errors).toHaveLength(1)
  expect(errors[0].path).toEqual(['layout', 'root', 'unexpected'])
  expect(errors[0].message).toBe('must be removed')
  const competing = invalid(file({ commands: { test: command({ executable: 'x', shell: 'x' }) } }))
  expect(competing).toHaveLength(1)
  expect(competing[0].path).toEqual(['commands', 'test', 'run'])
})

test('union diagnostics choose the schema position before an undeclared discriminator', () => {
  const runErrors = invalid(file({ commands: { test: command({ executable: 'pnpm', type: 'viewer' }) } }))
  expect(runErrors).toHaveLength(1)
  expect(runErrors[0].path).toEqual(['commands', 'test', 'run', 'type'])
  expect(runErrors[0].message).toBe('must be removed')
})
