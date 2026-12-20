import { expect, test } from 'bun:test'
import { parseCommandFile, parseConfig } from './parser'
import { MAX_DEPTH, MAX_FILE_BYTES, MAX_NODES } from './validation'

const filename = 'checks.commands.toml'
const minimal = 'version = 1\nid = "checks"\ncommands.test.run.executable = "pnpm"\n'
function errors(text: string) {
  const result = parseCommandFile(text, filename)
  if (result.ok) throw new Error('Expected failure')
  expect(result.errors.every(error => error.filename === filename)).toBe(true)
  return result.errors
}

test('parses root layout heights as viewport multiples or layout sizes', () => {
  for (const height of [0.5, 1, 2, '350px', '40%', '.5fr']) {
    const result = parseCommandFile(minimal + `[layout]
height = ${JSON.stringify(height)}
[layout.root]
type = "viewer"
id = "output"
kind = "command"
options.commandId = "test"
`, filename)
    expect(result).toMatchObject({ ok: true, value: { layout: { height } } })
  }
})

test('applies defaults and preserves order, argument boundaries and shell literals', () => {
  expect(parseConfig('version = 1', 'config.toml')).toEqual({ ok: true, value: { version: 1, projects: {} } })
  const result = parseCommandFile(minimal + `
[commands.greet]
inputs.name.label = "Name"
run = {
  executable = "echo",
  args = ["a,b", "", { input = "name" },],
}
[commands.echo]
run.shell = '''
echo "$HOME"
printf '%s\\n' done'''
`, filename)
  if (!result.ok) throw new Error(JSON.stringify(result.errors))
  expect(Object.keys(result.value.commands)).toEqual(['test', 'greet', 'echo'])
  expect(result.value.commands.test.run).toEqual({ executable: 'pnpm', args: [] })
  expect(result.value.commands.greet.run).toEqual({ executable: 'echo', args: ['a,b', '', { input: 'name' }] })
  expect(result.value.commands.echo.run).toEqual({ shell: 'echo "$HOME"\nprintf \'%s\\n\' done' })
})

test('retains multiple schema errors and field paths without invented coordinates', () => {
  const result = errors(minimal.replace('"pnpm"', '42') + 'commands.test.env.PORT = 4100')
  expect(result).toContainEqual(expect.objectContaining({
    path: ['commands', 'test', 'run', 'executable'], message: expect.stringContaining('string'),
  }))
  expect(result).toContainEqual(expect.objectContaining({ path: ['commands', 'test', 'env', 'PORT'] }))
  for (const error of result) {
    expect(error.line).toBeUndefined()
    expect(error.column).toBeUndefined()
  }
})

test.each([
  ['id = "second"', "Cannot redefine key 'id'"],
  ['[layout]\n[layout]', "Cannot redefine table 'layout'"],
  ['layout = {}\nlayout.id = "root"', "Cannot extend table 'layout'"],
  ['extra = [', 'Unterminated array'],
])('returns native syntax messages without JavaScript locations %#', (extra, message) => {
  expect(errors(minimal + extra)).toEqual([{ filename, path: [], code: 'syntax', message: expect.stringContaining(message) }])
})

test.each(['', '# comment only', 'version = 1\nid = null', minimal.replace('pnpm', 'p\\u0000npm')])(
  'rejects empty documents, null and NUL %#', text => { errors(text) },
)

test.each(['2026-01-02', '12:34:56', '2026-01-02T12:34:56', '2026-01-02T12:34:56Z', 'nan', 'inf', '-inf'])(
  'rejects unquoted %s before schema validation', value => {
    const args = minimal + 'commands.test.run.args = ["first", '
    expect(errors(args + value + ']')[0]).toMatchObject({
      path: ['commands', 'test', 'run', 'args', 1], code: 'schema',
      message: expect.stringContaining(/inf|nan/.test(value) ? 'finite' : 'Quote dates'),
    })
    expect(parseCommandFile(args + JSON.stringify(value) + ']', filename).ok).toBe(true)
  },
)

test('checks raw config values before applying defaults', () => {
  expect(parseConfig('version = 1\nprojects = 2026-01-02', 'config.toml')).toMatchObject({
    ok: false, errors: [{ path: ['projects'], message: expect.stringContaining('Quote dates') }],
  })
})

test('enforces UTF-8 bytes before parsing', () => {
  const exact = minimal + '#' + ' '.repeat(MAX_FILE_BYTES - minimal.length - 1)
  expect(parseCommandFile(exact, filename).ok).toBe(true)
  expect(errors('é'.repeat(MAX_FILE_BYTES / 2) + '!')[0].code).toBe('limit')
})

test('bounds depth and value count before schema validation, including the root value', () => {
  const deep = (depth: number) => 'x.'.repeat(depth - 1) + 'x = 0'
  const wide = (count: number) => 'x = [' + '0,'.repeat(count - 2) + ']'
  expect(errors(deep(MAX_DEPTH))[0].code).toBe('schema')
  expect(errors(deep(MAX_DEPTH + 1))[0].code).toBe('limit')
  expect(errors(wide(MAX_NODES))[0].code).toBe('schema')
  expect(errors(wide(MAX_NODES + 1))[0].code).toBe('limit')
})

test('record fields reject arrays', () => {
  expect(parseConfig('version = 1\nprojects = []', 'config.toml').ok).toBe(false)
  for (const field of ['inputs', 'env']) errors(minimal + `commands.test.${field} = []`)
})

test('reports local reference diagnostics at the original argument', () => {
  expect(errors(minimal + 'commands.test.run.args = [{ input = "missing" }]')[0]).toMatchObject({
    path: ['commands', 'test', 'run', 'args', 0], code: 'reference',
  })
})

test('fragment diagnostics retain the declaring field path', () => {
  const text = minimal + `
[layout.root]
id = "root"
type = "stack"
options.direction = "vertical"
items = [{ size = "1fr", content.ref = "group" }]

[layout.fragments.group]
type = "stack"
options.direction = "horizontal"
items = [{ size = "1fr", content.ref = "missing" }]
`
  expect(errors(text)[0]).toMatchObject({
    code: 'reference', path: ['layout', 'fragments', 'group', 'items', 0, 'content', 'ref'],
  })
  expect(errors(text + 'id = "group"')[0]).toMatchObject({
    code: 'schema', path: ['layout', 'fragments', 'group', 'id'],
  })
})

test('a fragment can supply the entire layout and legacy layout tables are rejected', () => {
  const viewer = 'type = "viewer"\nkind = "command"\noptions.commandId = "test"\n'
  const result = parseCommandFile(minimal + `[layout]
root = { ref = "workspace" }
height = "40%"
[layout.fragments.workspace]
` + viewer, filename)
  if (!result.ok) throw new Error(JSON.stringify(result.errors))
  expect(result.value.layout).toEqual({
    id: 'workspace', type: 'viewer', kind: 'command', options: { commandId: 'test' }, height: '40%',
  })
  expect(errors(minimal + '[layout]\nid = "workspace"\n' + viewer)).toContainEqual(
    expect.objectContaining({ code: 'schema', path: ['layout', 'root'] }),
  )
})
