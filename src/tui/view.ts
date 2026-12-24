import { truncateToWidth, visibleWidth } from '@earendil-works/pi-tui'
import type { Model, Run } from './runs'
import type { workspace } from './workspace'
import type { Output } from './output'

const mint = '\x1b[38;5;79m'
const muted = '\x1b[38;5;103m'
const gray = '\x1b[38;5;244m'
const highlight = '\x1b[48;5;79;38;5;234m'
const reset = '\x1b[0m'
const clean = (text: string) => text.replace(/\p{Cc}/gu, ' ')
const fit = (text: string, width: number) => truncateToWidth(text, width, '', true)
const status = (run?: Run) => !run ? 'Ready' : run.status === 'running' ? 'Running' :
  run.status === 'exited' ? 'Exit ' + run.exitCode : run.status

function list(width: number, height: number, label: string, focused: boolean, rows: string[], selected: number) {
  const edge = focused ? mint : muted
  const side = edge + '│' + reset
  const title = truncateToWidth('─ ' + label + ' ', width - 2)
  const start = Math.max(0, Math.min(selected - Math.floor((height - 2) / 2), rows.length - height + 2))
  const lines = [edge + '╭' + title + '─'.repeat(width - 2 - visibleWidth(title)) + '╮' + reset]
  for (let i = start; i < start + height - 2; i++) {
    const active = selected === i
    const text = (active ? ' › ' : '   ') + (rows[i] ?? (!i ? 'None yet' : ''))
    lines.push(side + (active ? focused ? highlight : mint : '') + fit(text, width - 2) + reset + side)
  }
  lines.push(edge + '╰' + '─'.repeat(width - 2) + '╯' + reset)
  return lines
}

export function sidebar(model: Model, indices: number[], command: number, latest: Run[][], history: Run[],
  selected: Run | undefined, mode: string, width: number, height: number, tree?: ReturnType<typeof workspace>['tree']) {
  const rows: string[] = []
  let current = -1
  function item(index: number, active: boolean, label: string, indent = '') {
    if (active) current = rows.length
    const run = latest[index]?.[0]
    const icon = !run ? '·' : run.status === 'running' ? '●' : run.exitCode === 0 ? '✓' : '×'
    rows.push(indent + icon + ' ' + clean(label))
  }
  if (tree) {
    const { panels } = tree
    // Panels arrive in layout order. Expand only the active tab's visible panes.
    let cursor = 0
    function branch(depth: number) {
      const panel = panels[cursor]
      const path = panel.path[depth]
      const indent = '  ' + '    '.repeat(depth)
      if (path) {
        const { group, tab } = path
        rows.push(muted + indent + clean(group.options.label || group.id))
        group.items.forEach(({ label }, i) => {
          rows.push((i === tab ? mint : gray) + indent + (i === tab ? '  ▾ ' : '  ▸ ') + clean(label))
          if (i === tab) {
            while (panels[cursor]?.path[depth]?.group === group) branch(depth + 1)
          }
        })
        return
      }
      cursor++
      const entry = model.entries[panel.index]
      const name = panel.label ?? (entry ? entry.definition.projectId + ' / ' + entry.label : 'Missing command')
      const position = panel.grid ? panel.grid + ' ' : ''
      item(panel.index, panel.active, position + name, indent)
    }
    for (const layout of model.layouts) {
      const expanded = layout === tree.layout
      rows.push((expanded ? mint + '▾ ' : gray + '▸ ') + clean(layout.document.title || layout.fileId))
      if (expanded) while (cursor < panels.length) branch(0)
    }
  } else {
    let project: string | undefined
    for (const index of indices) {
      const entry = model.entries[index]
      if (entry.definition.projectId !== project) {
        project = entry.definition.projectId
        rows.push(muted + clean(project))
      }
      item(index, index === command, entry.label)
    }
  }
  const split = Math.ceil(height * 0.6)
  const all = mode === 'all'
  const runs = history.map(run => {
    const finished = run.status === 'exited' || run.status === 'failed'
    const color = finished && !(mode !== 'commands' && run === selected) ? gray : ''
    const label = all ? clean(model.entries[run.command].label) : new Date(run.startedAt).toTimeString().slice(0, 8)
    return color + '#' + run.number + ' ' + status(run) + '  ' + label
  })
  return [...list(width, split, tree ? 'Layouts · ' + model.layouts.length : 'Commands · ' + indices.length, mode === 'commands', rows, current),
    ...list(width, height - split, (all ? 'All Runs' : 'History') + ' · ' + runs.length,
      mode !== 'commands', runs, selected ? history.indexOf(selected) : -1)]
}

export type Panel = { label: string; run?: Run; output?: Output; active: boolean }

// Cache the dashboard chrome between input events. Only terminal rows change while logs stream.
export function compose(layout: ReturnType<typeof workspace>, panels: Panel[], side: string[], title: string,
  hints: string[], input: boolean) {
  const { height, width } = layout.bounds
  const columns = width + (side.length ? visibleWidth(side[0]) + 1 : 0)
  const rows = Array.from({ length: height }, () => [] as { left: number; width: number; read: () => string }[])
  for (const { node, rect, selected } of layout.bars ?? []) {
    const tabs = node.items.map((item, i) => (selected === i ? highlight : muted) + ' ' + clean(item.label) + ' ' + reset).join(' ')
    const text = fit(tabs, rect.width)
    rows[rect.top].push({ ...rect, read: () => text })
  }
  const screens: string[][] = []
  layout.panels.forEach(({ rect }, i) => {
    const { label, active, run } = panels[i]
    const tint = active ? mint : muted
    const side = tint + '│' + reset
    const w = rect.width - 2
    const heading = fit(' ' + clean(label) + '  ' + (run ? '#' + run.number + ' · ' : '') + status(run), w)
    const top = tint + '╭' + '─'.repeat(w) + '╮' + reset
    const bottom = tint + '╰' + '─'.repeat(w) + '╯' + reset
    for (let y = 0; y < rect.height; y++) {
      const fixed = y === 0 ? top : y === rect.height - 1 ? bottom : y === 1 ? side + tint + heading + reset + side : null
      rows[rect.top + y].push({ ...rect, read: () => fixed ??
        side + fit(screens[i][y - 2] ?? (active && !run && y === 2 ? ' Press r to run' : ''), w) + reset + side })
    }
  })
  for (const row of rows) row.sort((a, b) => a.left - b.left)
  const footer = hints.map((text, i) => (i ? muted : mint) + fit(clean(text), columns) + reset)
  return () => {
    let scroll = 0
    panels.forEach(({ output, active }, i) => {
      screens[i] = output?.render(input && active) ?? []
      if (active) scroll = output?.offset ?? 0
    })
    const header = mint + fit(clean(title) + (scroll ? '   ↑ ' + scroll + ' lines' : ''), columns) + reset
    return [header, ...rows.map((row, i) => {
      let line = side.length ? side[i] + ' ' : ''
      let x = 0
      for (const part of row) {
        line += ' '.repeat(Math.max(0, part.left - x)) + part.read()
        x = part.left + part.width
      }
      return line
    }), ...footer]
  }
}
