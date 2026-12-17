import type { CommandLayout, DiscoveredConfiguration } from '../../shared/command-configuration'
import { resolveCommandViewer } from '../../shared/command-configuration/resolution'

export type Snapshot = DiscoveredConfiguration & { revision: string }

type Viewer = Extract<CommandLayout, { type: 'viewer' }>

function viewers(node: CommandLayout): Viewer[] {
  return node.type === 'viewer' ? [node] : node.items.flatMap(item => viewers(item.content))
}

export function dashboardModel(snapshot: Snapshot) {
  const { directory, revision } = snapshot
  const commands = snapshot.projects.flatMap(project => project.files.flatMap(({ document }) =>
    Object.entries(document.commands).map(([commandId, command]) => ({
      definition: { directory, projectId: project.id, fileId: document.id, commandId },
      command,
    }))))
  const projects = snapshot.projects.flatMap(project => {
    const layouts = project.files.flatMap(({ document }) => {
      if (!document.layout) return []
      const owner = { directory, projectId: project.id, fileId: document.id }
      return [{
        owner,
        title: document.title,
        layout: document.layout,
        viewers: viewers(document.layout).map(({ id, options }) => {
          const { definition, target } = resolveCommandViewer(snapshot, owner, options)
          return { id, definition, command: target?.command ?? null }
        }),
      }]
    })
    return layouts.length ? [{ id: project.id, layouts }] : []
  })
  return { directory, revision, projects, commands }
}

export type DashboardLayout = ReturnType<typeof dashboardModel>['projects'][number]['layouts'][number]
