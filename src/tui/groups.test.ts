import { expect, test } from 'bun:test'
import { parseCommandFile } from '../shared/command-configuration'
import { layoutBrowser } from './workspace'
import { dashboard } from './dashboard'
import type { Client } from './client'
import { groupedCommands } from './groups'

test('command navigation includes standalone rows and layout navigation restores nested tabs', () => {
  const file = parseCommandFile(`version = 1
id = "demo"
commands.first.run.shell = "true"
commands.standalone.run.shell = "true"
commands.second.run.shell = "true"
commands.inner.run.shell = "true"
[layout.root]
id = "root"
type = "tabs"
options = { label = "Tools", orientation = "horizontal" }
items = [
  { id = "a", label = "A", content = { id = "a-view", type = "viewer", kind = "command", options.commandId = "first" } },
  { id = "b", label = "B", content = { id = "b-view", type = "viewer", kind = "command", options.commandId = "second" } },
  { id = "c", label = "C", content = { ref = "nested" } },
  { id = "d", label = "D", content = { id = "d-view", type = "viewer", kind = "command", options.commandId = "first" } },
]
[layout.fragments.nested]
type = "tabs"
options = { label = "More", orientation = "vertical" }
items = [{ id = "x", label = "X", content = { id = "inner-view", type = "viewer", kind = "command", options.commandId = "inner" } }]
`, 'demo.toml')
  if (!file.ok) throw new Error(JSON.stringify(file.errors))
  const snapshot = { revision: 'test', directory: '.', projects: [{
    id: 'local', directory: '.', files: [{
      filename: 'demo.toml', document: file.value, paths: { cwd: '.', commands: {} },
    }],
  }] }
  const { entries } = groupedCommands(snapshot)
  const app = dashboard({} as Client, snapshot, [], { columns: 90, rows: 20 }, () => {}, () => {})
  try {
    app.handleInput('c')
    for (const label of ['first', 'standalone', 'second', 'inner']) {
      expect(app.render(90)[0]).toContain('local / ' + label)
      app.handleInput('\x1b[B')
    }
    app.handleInput('l')
    expect(app.render(90)[0]).toContain('local / inner')
    app.handleInput('t')
    expect(app.render(90)[0]).toContain('local / first')
    app.handleInput('t')
    for (const label of ['first', 'second', 'inner', 'first']) {
      expect(app.render(90)[0]).toContain('local / ' + label)
      app.handleInput('t')
    }
  } finally { app.dispose() }
  // A single outer tab has nowhere to advance when its inner tabs reach the end.
  const root = file.value.layout!
  if (root.type !== 'tabs') throw new Error('Expected tabs')
  const inner = { ...root, id: 'pair', items: root.items.slice(0, 2) }
  file.value.layout = { ...root, items: [{ ...root.items[0], content: inner }] }
  const browser = layoutBrowser(groupedCommands(snapshot))
  expect(browser.cycleTab()).toBe(2)
  expect(browser.cycleTab()).toBe(0)
  expect(entries.map(entry => entry.label)).toEqual(['first', 'standalone', 'second', 'inner'])
})

test('cross-project viewers leave commands under their owning project', async () => {
  const { discoverConfiguration, selectConfigurationDirectory } = await import('../server/configuration/discovery')
  const result = await discoverConfiguration(selectConfigurationDirectory('fixtures/main'))
  if (!result.ok) throw new Error(JSON.stringify(result.errors))
  const { entries } = groupedCommands(result.value)
  expect(entries.map(entry => entry.definition.projectId)).toEqual([
    'local', 'local', 'local', 'other', 'tools', 'tools', 'tools', 'tools',
  ])
})
