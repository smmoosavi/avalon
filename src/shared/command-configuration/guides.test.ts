import { expect, test } from 'bun:test'
import { parseCommandFile, parseConfig } from './parser'

async function examples(path: string) {
  const guide = await Bun.file(new URL('../../../' + path, import.meta.url)).text()
  return [...guide.matchAll(/```toml\n([\s\S]*?)```/g)].map(match => match[1])
}

test('the quickstart loads as a command file', async () => {
  const blocks = await examples('README.md')
  expect(blocks.length).toBeGreaterThanOrEqual(1)
  expect(parseCommandFile(blocks[0], 'commands.toml')).toMatchObject({ ok: true })
})

test('the command guide includes working minimal, full, login and layout examples', async () => {
  const blocks = await examples('docs/command-file-schema.md')
  expect(blocks.length).toBeGreaterThanOrEqual(4)
  for (const [index, block] of blocks.entries()) {
    // The login example can show just the fields of a single command.
    const text = index === 2 && !/^version\s*=/m.test(block)
      ? 'version = 1\nid = "example"\n[commands.login]\n' + block : block
    expect(parseCommandFile(text, 'guide.commands.toml')).toMatchObject({ ok: true })
  }
})

test('the configuration guide includes a working application configuration', async () => {
  const blocks = await examples('docs/configuration-files.md')
  expect(blocks.length).toBeGreaterThanOrEqual(1)
  expect(parseConfig(blocks[0], 'config.toml')).toMatchObject({ ok: true })
})

test('both arrangements in the fragment guide display the two local commands', async () => {
  const blocks = await examples('docs/command-file-schema.md')
  const example = blocks.find(block => block.includes('[layout.fragments.split]'))
  if (!example) throw new Error('Missing split layout example')
  for (const [id, type] of [['split', 'stack'], ['compact', 'tabs']]) {
    const text = example.replace('ref = "split"', `ref = "${id}"`)
    const result = parseCommandFile(text, 'system.commands.toml')
    expect(result).toMatchObject({
      ok: true,
      value: {
        commands: { clock: {}, directory: {} },
        layout: { items: [{ content: {
          id, type,
          items: ['clock', 'directory'].map(commandId => ({
            content: { id: commandId, type: 'viewer', options: { commandId } },
          })),
        } }] },
      },
    })
  }
})
