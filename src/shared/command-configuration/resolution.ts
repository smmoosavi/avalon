import type { CommandLayout, DefinitionIdentity } from './schemas'
import type { ValidatedCommandFile, ValidatedConfig } from './validation'

export interface CommandPaths {
  cwd: string
  executable: string
  script?: string
}
export interface DiscoveredFile {
  filename: string
  document: ValidatedCommandFile
  paths: { cwd: string; commands: Record<string, CommandPaths> }
}
export interface DiscoveredProject { id: string; directory: string; files: DiscoveredFile[] }
export interface DiscoveredConfiguration {
  directory: string
  config?: ValidatedConfig
  projects: DiscoveredProject[]
}

export function findDefinition(snapshot: DiscoveredConfiguration, definition: DefinitionIdentity) {
  const { directory, projectId, fileId, commandId } = definition
  if (directory !== snapshot.directory) return
  const project = snapshot.projects.find(project => project.id === projectId)
  const file = project?.files.find(file => file.document.id === fileId)
  if (!file || !Object.hasOwn(file.document.commands, commandId)) return
  return { file, command: file.document.commands[commandId] }
}

/** Resolve one viewer against the supplied snapshot, retaining its requested identity on a miss. */
export function resolveCommandViewer(
  snapshot: DiscoveredConfiguration,
  owner: Pick<DefinitionIdentity, 'projectId' | 'fileId'>,
  options: Extract<CommandLayout, { type: 'viewer' }>['options'],
) {
  const definition = { directory: snapshot.directory, projectId: owner.projectId, fileId: owner.fileId, ...options }
  return { definition, target: findDefinition(snapshot, definition) }
}
