import { expect, test } from 'bun:test'

// Native behavior on the minimum supported runtime, Bun 1.4.4.
test('TOML preserves command order, dotted keys, mixed arrays and literal scripts', () => {
  const { commands } = Bun.TOML.parse(String.raw`
[commands.zulu]
run = {
  executable = "echo",
  args = ["Hello", { input = "name" },],
}

[commands.alpha]
run.shell = '''
echo "$HOME" # literal
  printf '%s\n' done'''
`) as { commands: Record<string, unknown> }
  expect(Object.keys(commands)).toEqual(['zulu', 'alpha'])
  expect(commands.zulu).toEqual({ run: { executable: 'echo', args: ['Hello', { input: 'name' }] } })
  expect(commands.alpha).toEqual({ run: { shell: 'echo "$HOME" # literal\n  printf \'%s\\n\' done' } })
})

test('TOML returns Temporal objects and non-finite numbers before serialization', () => {
  const { dates, numbers } = Bun.TOML.parse(`
dates = [2026-01-02, 12:34:56, 2026-01-02T12:34:56, 2026-01-02T12:34:56Z]
numbers = [nan, +inf, -inf]
`) as { dates: unknown[]; numbers: number[] }
  expect(dates.map(value => Object.prototype.toString.call(value))).toEqual([
    '[object Temporal.PlainDate]', '[object Temporal.PlainTime]',
    '[object Temporal.PlainDateTime]', '[object Temporal.Instant]',
  ])
  expect(numbers).toEqual([NaN, Infinity, -Infinity])
})

test.each([
  ['title = "a"\ntitle = "b"', "Cannot redefine key 'title'"],
  ['[commands]\n[commands]', "Cannot redefine table 'commands'"],
  ['options = {}\noptions.gap = 8', "Cannot extend table 'options'"],
])('TOML rejects redefinitions with a JavaScript call site %#', (text, message) => {
  try {
    Bun.TOML.parse(text)
    throw new Error('Expected a syntax error')
  } catch (error) {
    expect(error).toBeInstanceOf(SyntaxError)
    expect((error as Error).message).toContain(message)
    // The associated line and column refer to this test file.
    expect((error as { sourceURL: string }).sourceURL).toEndWith('bun-toml.test.ts')
  }
})
