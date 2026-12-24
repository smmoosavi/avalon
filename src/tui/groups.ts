import { resolveCommandViewer, type CommandLayout, type DiscoveredConfiguration } from '../shared/command-configuration'

type Tabs = Extract<CommandLayout, { type: 'tabs' }>
export type Location = {
  node: Extract<CommandLayout, { type: 'viewer' }>
  index: number
  path: { group: Tabs; tab: number }[]
  label?: string
}

// Commands have one identity per definition. Each occurrence in a layout has
// its own identity, even when the viewer refers to another project's command.
export function groupedCommands(snapshot: DiscoveredConfiguration) {
  const files = snapshot.projects.flatMap(project => project.files.map(({ document }) => ({
    document, projectId: project.id, fileId: document.id,
  })))
  const entries = files.flatMap(({ document, projectId, fileId }) =>
    Object.entries(document.commands).map(([commandId, command]) => ({
      definition: { directory: snapshot.directory, projectId, fileId, commandId },
      command, label: command.title || commandId,
    })))
  const positions = new Map(entries.map(({ command }, i) => [command, i]))
  const layouts = files.flatMap(owner => {
    const root = owner.document.layout
    if (!root) return []
    const locations = new Map<CommandLayout, Location>()
    function visit(node: CommandLayout, path: Location['path']) {
      if (node.type === 'viewer') {
        const { target } = resolveCommandViewer(snapshot, owner, node.options)
        const index = target ? positions.get(target.command) ?? -1 : -1
        const label = node.wrap?.find(w => w.type === 'withTitle')?.options.title
        locations.set(node, { node, index, path, label })
      } else {
        node.items.forEach(({ content }, tab) =>
          visit(content, node.type === 'tabs' ? [...path, { group: node, tab }] : path))
      }
    }
    visit(root, [])
    const viewers = [...locations.values()].filter(item => item.index >= 0)
    return viewers.length ? [{ ...owner, root, locations, viewers }] : []
  })
  return { entries, layouts }
}
