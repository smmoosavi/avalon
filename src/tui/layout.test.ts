import { expect, test } from 'bun:test'
import { parseCommandFile } from '../shared/command-configuration'
import { arrange, tracks } from './layout'

test('fixed tracks, percentages and weighted remainder share integer boundaries', () => {
  expect(tracks(['80px', '25%', '1fr', '2fr'], 100, 8)).toEqual([0, 10, 35, 57, 100])
  expect(tracks(['320px', '160px'], 15, 16)).toEqual([0, 10, 15])
})

test('resolved tabs preserve grid spans and switch to nested stacks', () => {
  const file = parseCommandFile(`version = 1
id = "test"
[layout.root]
id = "views"
type = "tabs"
options = { label = "Views", orientation = "horizontal" }
items = [
  { id = "a", label = "Grid", content = { ref = "grid" } },
  { id = "b", label = "Stack", content = { ref = "stack" } },
]
[layout.fragments.grid]
type = "grid"
options = { columns = ["1fr","1fr"], rows = ["1fr","2fr"] }
items = [{ column = 1, columnSpan = 2, row = 2, content = { ref = "output" } }]
[layout.fragments.stack]
type = "stack"
options.direction = "horizontal"
items = [{ size = "1fr", content = { id = "other", type = "viewer", kind = "command", options.commandId = "hello" } }]
[layout.fragments.output]
type = "viewer"
kind = "command"
options.commandId = "hello"
`, 'test.toml')
  if (!file.ok) throw new Error(JSON.stringify(file.errors))
  const root = file.value.layout!
  const rect = { left: 20, top: 1, width: 79, height: 22 }
  expect(arrange(root, rect, new Map()).panes[0].rect).toEqual({ left: 20, top: 9, width: 79, height: 14 })
  expect(arrange(root, rect, new Map([[root, 1]])).panes[0].rect).toEqual({ ...rect, top: 2, height: 21 })
})
