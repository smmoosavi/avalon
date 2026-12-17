import { expect, test } from 'bun:test'
import { validateCommandFile, validateConfig } from './validation'

// Characterizes the built-in parser evaluated before choosing the YAML boundary.
// Bun 1.4.4 has no AST, tag policy, duplicate-key policy or parse limits options.
test('Bun silently loses duplicate keys, custom tags and merge-key syntax', () => {
  expect(Bun.YAML.parse('id: first\nid: second')).toEqual({ id: 'second' })
  expect(Bun.YAML.parse('value: !custom text')).toEqual({ value: 'text' })
  expect(Bun.YAML.parse('base: &base {value: text}\nmerged: {<<: *base}')).toEqual({
    base: { value: 'text' }, merged: { value: 'text' },
  })
})

test('Bun exposes multiple documents as an array, not document metadata', () => {
  expect(Bun.YAML.parse('version: 1\n---\nversion: 2')).toEqual([{ version: 1 }, { version: 2 }])
})

test('Bun aliases share collection identity and may be cyclic', () => {
  const shared = Bun.YAML.parse('base: &base [x]\nother: *base') as { base: unknown; other: unknown }
  expect(shared.base).toBe(shared.other)
  const cycle: unknown = Bun.YAML.parse('cycle: &cycle [*cycle]')
  expect(validateConfig(cycle, 'cycle.yaml').ok).toBe(false)
})

test('Bun accepts deeper trees than the application validation limit', () => {
  const deep: unknown = Bun.YAML.parse('['.repeat(128) + '0' + ']'.repeat(128))
  const result = validateConfig(deep, 'deep.yaml')
  expect(result.ok).toBe(false)
  if (!result.ok) expect(result.errors[0].code).toBe('limit')
})

test('Bun reports generic syntax errors without YAML source metadata', () => {
  expect(() => Bun.YAML.parse('version: 1\ncommands: [')).toThrow('YAML Parse error: Unexpected token')
  // Error.line/column are the JS call site, and must not be used as YAML locations.
})

test('the minimal/full command and config examples in the guides validate', async () => {
  const commandGuide = await Bun.file(new URL('../../../docs/command-file-schema.md', import.meta.url)).text()
  const examples = [...commandGuide.matchAll(/```yaml\n([\s\S]*?)```/g)].map(match => match[1])
  expect(examples.length).toBe(4)
  for (const text of [examples[0], examples[1], examples[3]]) {
    const result = validateCommandFile(Bun.YAML.parse(text) as unknown, 'guide.commands.yaml')
    expect(result.ok).toBe(true)
  }
  // The third example is a command fragment; place it in a complete file.
  const fragment: unknown = Bun.YAML.parse(examples[2])
  expect(validateCommandFile({ version: 1, id: 'example', commands: { login: fragment } }, 'guide.commands.yaml').ok).toBe(true)
  const configGuide = await Bun.file(new URL('../../../docs/configuration-files.md', import.meta.url)).text()
  const config = configGuide.match(/```yaml\n([\s\S]*?)```/)?.[1]
  expect(config).toBeDefined()
  expect(validateConfig(Bun.YAML.parse(config!), 'config.yaml').ok).toBe(true)
})
