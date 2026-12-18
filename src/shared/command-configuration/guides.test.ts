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

test('the reference examples are complete configuration files', async () => {
  const blocks = await examples('docs/configuration-reference.md')
  expect(blocks.some(block => block.includes('[projects.backend]'))).toBe(true)
  for (const block of blocks) {
    const result = block.includes('[projects.') ? parseConfig(block, 'config.toml')
      : parseCommandFile(block, 'commands.toml')
    expect(result).toMatchObject({ ok: true })
  }
})

test('the tutorial loads after each edit, including the split and external project', async () => {
  const blocks = await examples('docs/tutorial.md')
  const [first, version, summary, worker, check, login, privileged, stack, fragments, grid,
    header, viewers, website, config, external] = blocks
  expect(blocks).toHaveLength(15)
  expect(parseCommandFile(first, 'commands.toml')).toMatchObject({ ok: true })
  const [base, viewer] = first.split('[layout.root]')
  let commands = base
  for (const addition of [version, summary, worker, check, login, privileged]) {
    commands += addition
    expect(parseCommandFile(commands + '[layout.root]' + viewer, 'commands.toml')).toMatchObject({ ok: true })
  }
  for (const [id, type] of [['split', 'stack'], ['compact', 'tabs']]) {
    const layout = fragments.replace('ref = "split"', `ref = "${id}"`)
    expect(parseCommandFile(commands + layout, 'commands.toml')).toMatchObject({
      ok: true,
      value: {
        commands: { worker: {}, check: {} },
        layout: {
          id, type, height: 0.75,
          items: [
            { content: { id: 'logs', type: 'viewer', options: { commandId: 'worker' } } },
            { content: { id: 'check', type: 'viewer', options: { commandId: 'check' } } },
          ],
        },
      },
    })
  }
  for (const layout of [stack, grid, '']) {
    expect(parseCommandFile(commands + layout, 'commands.toml')).toMatchObject({ ok: true })
  }

  const dashboard = header + grid.split('[layout.fragments.logs]')[0] + viewers
  expect(parseCommandFile(dashboard, 'dashboard.commands.toml')).toMatchObject({ ok: true })
  expect(parseConfig(config, 'config.toml')).toMatchObject({ ok: true })
  expect(parseCommandFile(website, 'commands.toml')).toMatchObject({ ok: true })
  const connected = dashboard.replace(/\[layout\.fragments\.check\][^[]+/, external)
  expect(parseCommandFile(connected, 'dashboard.commands.toml')).toMatchObject({
    ok: true,
    value: { layout: { items: [
      { content: { options: { fileId: 'tools', commandId: 'worker' } } },
      { content: { items: [
        { content: { options: { projectId: 'website', fileId: 'checks', commandId: 'build' } } },
        { content: { options: { fileId: 'tools', commandId: 'login' } } },
      ] } },
    ] } },
  })
})
