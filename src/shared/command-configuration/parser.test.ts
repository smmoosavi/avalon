import { expect, test } from 'bun:test'
import { parseCommandFile, parseConfig, MAX_ALIASES } from './parser'
import { MAX_DEPTH, MAX_FILE_BYTES, MAX_NODES } from './validation'

const minimal = 'version: 1\nid: checks\ncommands:\n  test:\n    run: {executable: pnpm}\n'
function errors(text: string) {
  const result = parseCommandFile(text, 'test.commands.yaml')
  expect(result.ok).toBe(false)
  if (result.ok) throw new Error('Expected failure')
  expect(result.errors.every(error => error.filename === 'test.commands.yaml')).toBe(true)
  return result.errors
}

test('parses root layout heights as viewport multiples or layout sizes', () => {
  for (const [yaml, height] of [['.5', 0.5], ['1', 1], ['2', 2], ['350px', '350px'], ['40%', '40%'], ['.5fr', '.5fr']]) {
    const result = parseCommandFile(minimal + `layout:
  height: ${yaml}
  type: viewer
  id: output
  kind: command
  options: { commandId: test }
`, 'checks.commands.yaml')
    expect(result).toMatchObject({ ok: true, value: { layout: { height } } })
  }
})

test('parses config and command files with defaults and document markers', () => {
  expect(parseConfig('version: 1', 'config.yaml')).toEqual({ ok: true, value: { version: 1, projects: {} } })
  const result = parseCommandFile('---\n' + minimal + '...\n', 'checks.commands.yaml')
  expect(result.ok).toBe(true)
  if (result.ok) expect(result.value.commands.test.run).toEqual({ executable: 'pnpm', args: [] })
})

test('parses every documented YAML example through the production text API', async () => {
  const commandGuide = await Bun.file(new URL('../../../docs/command-file-schema.md', import.meta.url)).text()
  const examples = [...commandGuide.matchAll(/```yaml\n([\s\S]*?)```/g)].map(match => match[1])
  for (const text of [examples[0], examples[1], examples[3]]) expect(parseCommandFile(text, 'guide.commands.yaml').ok).toBe(true)
  const configGuide = await Bun.file(new URL('../../../docs/configuration-files.md', import.meta.url)).text()
  const config = configGuide.match(/```yaml\n([\s\S]*?)```/)![1]
  expect(parseConfig(config, 'config.yaml').ok).toBe(true)
})

test('returns precise semantic locations with field paths and filenames', () => {
  const result = errors(minimal.replace('executable: pnpm', 'executable: 42'))
  expect(result[0].path).toEqual(['commands', 'test', 'run', 'executable'])
  expect(result[0].line).toBe(5)
  expect(result[0].column).toBe(23)
  expect(result[0].message).toContain('string')
})

test('rejects duplicate keys at the actual YAML source location', () => {
  const result = errors(minimal + 'id: second\n')
  expect(result[0].message).toContain('unique')
  expect(result[0].line).toBe(6)
  expect(result[0].column).toBe(1)
  errors(minimal.replace('executable: pnpm', 'executable: pnpm, executable: bun'))
  errors(minimal.replace('commands:', 'commands:\n  test: {run: {shell: echo}}'))
})

test.each([
  minimal + '---\n' + minimal,
  minimal + '---\n',
  minimal + '...\n---\nversion: 1',
  '', '# comment only\n', '[{version: 1}, {version: 1}]',
])('rejects multiple/empty documents and invalid roots %#', text => { errors(text) })

test.each([
  minimal.replace('pnpm', '!custom pnpm'),
  minimal.replace('pnpm', '!<tag:example.org,2026:custom> pnpm'),
  minimal.replace('pnpm', '!!binary SGk='),
  minimal.replace('pnpm', '!!timestamp 2026-01-01'),
  minimal.replace('pnpm', '!!set {a, b}'),
  minimal.replace('pnpm', '!!omap [{a: b}]'),
  '%YAML 1.1\n---\n' + minimal,
  minimal.replace('run: {executable: pnpm}', 'run: {<<: {executable: pnpm}}'),
])('rejects custom/non-JSON tags, merges and YAML 1.1 %#', text => { errors(text) })

test('accepts standard JSON tags, quoted syntax and literal shell source', () => {
  const text = minimal.replace('pnpm', '!!str pnpm')
  expect(parseCommandFile(text, 'test.yaml').ok).toBe(true)
  const shell = minimal.replace('run: {executable: pnpm}', 'run:\n      shell: |\n        echo "!custom <<: *alias ---"\n        printf \'%s\' "${HOME}"')
  const result = parseCommandFile(shell, 'shell.yaml')
  expect(result.ok).toBe(true)
  if (result.ok) expect(result.value.commands.test.run).toEqual({ shell: 'echo "!custom <<: *alias ---"\nprintf \'%s\' "${HOME}"\n' })
})

test('rejects syntax errors with genuine source coordinates', () => {
  const result = errors(minimal.replace('pnpm}', '['))
  expect(result[0].code).toBe('syntax')
  expect(result[0].line).toBeGreaterThanOrEqual(5)
  expect(result[0].column).toBeGreaterThan(0)
})

test('enforces UTF-8 bytes before parsing, with no fabricated source position', () => {
  const result = errors('#' + 'é'.repeat(MAX_FILE_BYTES / 2))
  expect(result[0].code).toBe('limit')
  expect(result[0].line).toBeUndefined()
  expect(result[0].column).toBeUndefined()
})

test('bounds flow/block nesting before AST composition and expanded nodes before conversion', () => {
  expect(errors('['.repeat(1_000) + '0' + ']'.repeat(1_000))[0].code).toBe('limit')
  const block = Array.from({ length: MAX_DEPTH + 4 }, (_, i) => ' '.repeat(i * 2) + 'a:').join('\n')
  expect(errors(block)[0].code).toBe('limit')
  expect(errors('- x\n'.repeat(MAX_NODES + 1))[0].code).toBe('limit')
})

test('allows bounded scalar and collection aliases without templating', () => {
  const text = 'version: 1\nid: aliases\ncommands:\n  first: &command\n    run:\n      executable: &exe pnpm\n      args: [test, *exe]\n  second: *command\n'
  const result = parseCommandFile(text, 'aliases.yaml')
  expect(result.ok).toBe(true)
  if (result.ok) {
    expect(Object.keys(result.value.commands)).toEqual(['first', 'second'])
    expect(result.value.commands.first.title).toBe('first')
    expect(result.value.commands.second.title).toBe('second')
    expect(result.value.commands.second.run).toEqual({ executable: 'pnpm', args: ['test', 'pnpm'] })
  }
})

test('rejects cycles, unresolved aliases, excessive aliases and expansion bombs', () => {
  expect(errors('cycle: &cycle [*cycle]')[0].code).toBe('limit')
  expect(errors(minimal.replace('pnpm', '*missing'))[0].message).toContain('alias')
  const tooMany = minimal.replace('run: {executable: pnpm}', 'run: {executable: &exe pnpm, args: [' + Array(MAX_ALIASES + 1).fill('*exe').join(', ') + ']}')
  expect(errors(tooMany)[0].code).toBe('limit')
  const bomb = ['a: &a [x, x, x, x, x, x, x, x, x, x]', ...Array.from({ length: 8 }, (_, i) => {
    const previous = String.fromCharCode(97 + i)
    const next = String.fromCharCode(98 + i)
    return `${next}: &${next} [${Array(10).fill('*' + previous).join(', ')}]`
  })].join('\n')
  expect(errors(bomb)[0].code).toBe('limit')
})

test.each([
  minimal.replace('pnpm', '"p\\0npm"'),
  minimal.replace('pnpm', '.inf'),
  minimal.replace('pnpm', '.nan'),
  'version: 1\n? [a, b]\n: value',
  'version: 1\n1: value',
])('rejects NUL/non-JSON/nonstrings after YAML resolution %#', text => { errors(text) })

test('reports local reference diagnostics at source occurrences', () => {
  const text = minimal.replace('executable: pnpm', 'executable: pnpm, args: [{input: missing}]')
  const result = errors(text)
  expect(result[0].path).toEqual(['commands', 'test', 'run', 'args', 0])
  expect(result[0].code).toBe('reference')
  expect(result[0].line).toBe(5)
})

test('semantic locations account for multiline scalars, CRLF and aliases', () => {
  const multiline = minimal.replace('run: {executable: pnpm}', 'title: |\n      First line\n      Second line\n    run: {executable: 42}')
  expect(errors(multiline)[0].line).toBe(8)
  expect(errors(minimal.replace('pnpm', '42').replaceAll('\n', '\r\n'))[0].line).toBe(5)
  const alias = 'version: 1\nid: checks\ncommands:\n  first: &command\n    run: {executable: pnpm, args: [{input: missing}]}\n  second: *command\n'
  const result = errors(alias)
  expect(result.find(error => error.path[1] === 'second')?.line).toBe(6)
})

test('bounds lexer work even in comment-only input below the byte cap', () => {
  const result = errors('#\n'.repeat(MAX_NODES * 8 + 1))
  expect(result[0].code).toBe('limit')
  expect(result[0].message).toContain('token')
})

test('YAML record fields reject sequences', () => {
  expect(parseConfig('version: 1\nprojects: []', 'config.yaml').ok).toBe(false)
  for (const field of ['inputs', 'env']) errors(minimal.replace('    run:', `    ${field}: []\n    run:`))
})

test('large project mappings reach the node budget with linear duplicate checking', () => {
  const projects = Array.from({ length: 18_000 }, (_, i) => `  project_${i}: {path: .}`).join('\n')
  const result = parseConfig('version: 1\nprojects:\n' + projects, 'config.yaml')
  expect(result.ok).toBe(false)
  if (!result.ok) expect(result.errors[0].code).toBe('limit')
})

test('the AST alias budget is authoritative, including its acceptance boundary', () => {
  const exact = minimal.replace('run: {executable: pnpm}', 'run: {executable: &exe pnpm, args: [' + Array(MAX_ALIASES).fill('*exe').join(', ') + ']}')
  expect(parseCommandFile(exact, 'aliases.yaml').ok).toBe(true)
  const nested = 'version: 1\nid: aliases\ncommands:\n  first: &cmd\n    run:\n      executable: &exe pnpm\n      args: [*exe, *exe, *exe]\n' + Array.from({ length: 6 }, (_, i) => `  other_${i}: *cmd\n`).join('')
  expect(parseCommandFile(nested, 'aliases.yaml').ok).toBe(true)
})

test('fragment diagnostics retain the declaring YAML location', () => {
  const text = `version: 1
id: checks
layout:
  id: root
  type: stack
  options: { direction: vertical }
  items: [{ size: 1fr, content: { ref: group } }]
  fragments:
    group:
      type: stack
      options: { direction: horizontal }
      items:
        - size: 1fr
          content:
            ref: missing
`
  expect(errors(text)[0]).toMatchObject({
    code: 'reference', path: ['layout', 'fragments', 'group', 'items', 0, 'content', 'ref'],
    line: 15, column: 18,
  })
  expect(errors(text.replace('      type:', '      id: group\n      type:'))[0]).toMatchObject({
    code: 'schema', path: ['layout', 'fragments', 'group', 'id'], line: 10, column: 11,
  })
})
