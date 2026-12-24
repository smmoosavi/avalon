import type { CommandLayout } from '../shared/command-configuration'

export type Rect = { left: number; top: number; width: number; height: number }
type Viewer = Extract<CommandLayout, { type: 'viewer' }>
type Tabs = Extract<CommandLayout, { type: 'tabs' }>

// Convert browser tracks to cell boundaries. Scale fixed tracks together if they overflow.
export function tracks(sizes: string[], length: number, pixelsPerCell: number) {
  const values = sizes.map(size => Number.parseFloat(size))
  const fixed = sizes.map((size, i) => size.endsWith('fr') ? 0 :
    size.endsWith('%') ? values[i] * length / 100 : values[i] / pixelsPerCell)
  const total = fixed.reduce((sum, n) => sum + n, 0)
  const weights = sizes.map((size, i) => size.endsWith('fr') ? values[i] : 0)
  const weight = weights.reduce((sum, n) => sum + n, 0)
  let edge = 0
  return [0, ...fixed.map((n, i) => {
    edge += total > length ? n * length / total : n + (length - total) * weights[i] / (weight || 1)
    return Math.round(edge)
  })]
}

export function arrange(root: CommandLayout, bounds: Rect, active: Map<CommandLayout, number>) {
  const panes: { node: Viewer; rect: Rect; grid?: string }[] = []
  const bars: { node: Tabs; rect: Rect; selected: number }[] = []
  function visit(node: CommandLayout, rect: Rect, grid?: string) {
    const { left, top, width, height } = rect
    if (node.type === 'viewer') {
      panes.push({ node, rect, grid })
    } else if (node.type === 'tabs') {
      const selected = active.get(node) ?? 0
      bars.push({ node, rect, selected })
      const tab = node.items[selected]
      if (tab) visit(tab.content, { left, top: top + 1, width, height: Math.max(0, height - 1) }, grid)
    } else if (node.type === 'stack') {
      const row = node.options.direction === 'horizontal'
      const edges = tracks(node.items.map(item => item.size), row ? width : height, row ? 8 : 16)
      node.items.forEach(({ content }, i) => {
        const size = edges[i + 1] - edges[i]
        visit(content, row ? { ...rect, left: left + edges[i], width: size }
          : { ...rect, top: top + edges[i], height: size }, grid)
      })
    } else {
      const x = tracks(node.options.columns, width, 8)
      const y = tracks(node.options.rows, height, 16)
      for (const { column, row, columnSpan, rowSpan, content } of node.items) {
        const i = column - 1
        const j = row - 1
        visit(content, { left: left + x[i], top: top + y[j],
          width: x[i + columnSpan] - x[i], height: y[j + rowSpan] - y[j] }, '[' + row + ',' + column + ']')
      }
    }
  }
  visit(root, bounds)
  return { panes, bars }
}
