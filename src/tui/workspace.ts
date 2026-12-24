import type { CommandLayout } from '../shared/command-configuration'
import { arrange, type Rect } from './layout'
import type { Location } from './groups'
import type { Model } from './runs'

type Direction = 'left' | 'right' | 'up' | 'down'

// Compare edges on the movement axis, then centers on the perpendicular axis.
// Prefer panes sharing a row/column over diagonal candidates across a gap.
function neighbor<T extends { rect: Rect }>(panes: T[], from: Rect, direction: Direction) {
  const horizontal = direction === 'left' || direction === 'right'
  const forward = direction === 'right' || direction === 'down'
  const axis = horizontal ? 'left' : 'top'
  const size = horizontal ? 'width' : 'height'
  const cross = horizontal ? 'top' : 'left'
  const span = horizontal ? 'height' : 'width'
  const candidates = panes.flatMap(pane => {
    const to = pane.rect
    const gap = forward ? to[axis] - from[axis] - from[size] : from[axis] - to[axis] - to[size]
    if (gap < 0) return []
    const distance = Math.abs(2 * (to[cross] - from[cross]) + to[span] - from[span])
    const diagonal = Number(distance >= to[span] + from[span])
    return [{ pane, gap, distance, diagonal }]
  })
  return candidates.sort((a, b) => a.diagonal - b.diagonal || a.gap - b.gap || a.distance - b.distance)[0]?.pane
}

type Position = { projectId: string; fileId: string; viewerId: string }

export function layoutBrowser(model: Model, position?: Position) {
  const { layouts } = model
  const tabs = new Map<CommandLayout, number>()
  const remembered = new Map<number, Location>()
  const last = new Map<CommandLayout, Location>()
  let file = 0
  let focus: Location | undefined

  function select(item?: Location) {
    if (!item || item.index < 0) return
    focus = item
    file = layouts.findIndex(layout => layout.locations.has(item.node))
    remembered.set(item.index, item)
    last.set(layouts[file].root, item)
    for (const { group, tab } of item.path) {
      tabs.set(group, tab)
      last.set(group.items[tab].content, item)
    }
    return item.index
  }
  const restored = position && layouts.find(layout => layout.projectId === position.projectId &&
    layout.fileId === position.fileId)?.viewers.find(v => v.node.id === position.viewerId)
  select(restored ?? layouts[0]?.viewers[0])

  function positionOfFocus(): Position | undefined {
    if (!focus) return
    const { projectId, fileId } = layouts[file]
    return { projectId, fileId, viewerId: focus.node.id }
  }

  function show(command: number) {
    return select(remembered.get(command) ?? layouts[file]?.viewers.find(v => v.index === command)
      ?? layouts.flatMap(layout => layout.viewers).find(v => v.index === command) ?? focus)
  }
  function changeFile(step: number) {
    const layout = layouts[(file + step + layouts.length) % layouts.length]
    if (layout) return select(last.get(layout.root) ?? layout.viewers[0])
  }
  function cycleTab() {
    const layout = layouts[file]
    if (!layout || !focus) return
    const path = focus.path.length ? focus.path : layout.viewers.find(v => v.path.length)?.path.slice(0, 1)
    if (!path) return
    let wrap: Location | undefined
    for (let i = path.length - 1; i >= 0; i--) {
      const { group } = path[i]
      const current = tabs.get(group) ?? 0
      for (let step = 1; step < group.items.length; step++) {
        const next = current + step
        const tab = next % group.items.length
        const item = last.get(group.items[tab].content) ??
          layout.viewers.find(v => v.path.some(p => p.group === group && p.tab === tab))
        if (!item) continue
        if (next < group.items.length) return select(item)
        // Prefer advancing an ancestor, otherwise wrap the outermost viable group.
        wrap = item
        break
      }
    }
    return select(wrap)
  }
  function visible(bounds: Rect) {
    const layout = layouts[file]
    const { panes, bars } = arrange(layout.root, bounds, tabs)
    const panels = panes.map(({ node, rect, grid }) => {
      const item = layout.locations.get(node)!
      return { ...item, rect, grid, active: item === focus }
    })
    return { panels, bars, title: layout.document.title || layout.fileId }
  }
  function move(direction: Direction, bounds: Rect) {
    const { panels } = visible(bounds)
    const current = panels.find(p => p.active)
    if (!current) return
    const target = neighbor(panels.filter(p => p.index >= 0 && !p.active), current.rect, direction)
    if (target) return select(layouts[file].locations.get(target.node))
  }
  return { positionOfFocus, show, changeFile, cycleTab, visible, move, get command() { return focus?.index } }
}

export function workspace(browser: ReturnType<typeof layoutBrowser>, command: number, browsing: boolean, bounds: Rect, zoom: boolean) {
  const tree = browsing ? browser.visible(bounds) : undefined
  const compact = zoom || tree?.panels.some(({ rect }) => rect.width < 15 || rect.height < 5)
  const layout = compact ? undefined : tree
  const panels = layout?.panels ?? [{ index: command, active: true, rect: bounds, label: undefined }]
  const area = panels.find(p => p.active)?.rect ?? bounds
  return { panels, area, bars: layout?.bars, bounds, tree }
}
