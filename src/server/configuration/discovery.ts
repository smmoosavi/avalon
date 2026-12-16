import { constants } from 'node:fs'
import { open, readdir, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { isAbsolute, join, resolve } from 'node:path'
import {
  idSchema, MAX_FILE_BYTES, parseCommandFile, parseConfig,
  type Diagnostic, type Result, type ValidatedCommandFile, type ValidatedConfig,
} from '../../shared/command-configuration'
import { resolveConfigPath, resolveFilePaths } from './paths'

export type DiscoveryDiagnostic = Omit<Diagnostic, 'code'> & { code: Diagnostic['code'] | 'io' | 'duplicate' }
export type DiscoveryResult<T> = { ok: true; value: T } | { ok: false; errors: DiscoveryDiagnostic[] }
export interface ConfigurationDirectory { directory: string; explicit: boolean }
export interface DiscoveredFile { filename: string; document: ValidatedCommandFile; paths: ReturnType<typeof resolveFilePaths> }
export interface DiscoveredProject { id: string; directory: string; files: DiscoveredFile[] }
export interface DiscoveredConfiguration {
  directory: string
  config?: ValidatedConfig
  projects: DiscoveredProject[]
}

/** Defaults are evaluated per call; callers can supply an isolated environment. */
export function selectConfigurationDirectory(
  configDir?: string,
  context: { cwd?: string; home?: string; env?: { XDG_CONFIG_HOME?: string } } = {},
): ConfigurationDirectory {
  const cwd = context.cwd ?? process.cwd()
  const home = context.home ?? homedir()
  const env = context.env ?? process.env
  return {
    directory: configDir === undefined
      ? resolve(cwd, env.XDG_CONFIG_HOME && isAbsolute(env.XDG_CONFIG_HOME) ? env.XDG_CONFIG_HOME : join(home, '.config'), 'command-center')
      : resolve(cwd, configDir),
    explicit: configDir !== undefined,
  }
}

const missing = (error: unknown) => (error as NodeJS.ErrnoException).code === 'ENOENT'
const io = (filename: string, error: unknown): DiscoveryDiagnostic => ({
  filename, path: [], code: 'io',
  message: error instanceof Error ? error.message : 'Unable to access path',
})
const compare = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0

/** Read at most the parser's byte budget plus one, including if a file grows after stat. */
async function readDocument<T>(filename: string, parser: (text: string, filename: string) => Result<T>, optional = false): Promise<DiscoveryResult<T | undefined>> {
  let file
  try {
    file = await open(filename, constants.O_RDONLY | constants.O_NONBLOCK)
    const info = await file.stat()
    if (!info.isFile()) return { ok: false, errors: [io(filename, new Error('Expected a regular file'))] }
    if (info.size > MAX_FILE_BYTES) return { ok: false, errors: [{ filename, path: [], code: 'limit', message: `File exceeds ${MAX_FILE_BYTES} bytes` }] }
    const buffer = Buffer.alloc(MAX_FILE_BYTES + 1)
    let length = 0
    while (length < buffer.length) {
      const { bytesRead } = await file.read(buffer, length, buffer.length - length, null)
      if (!bytesRead) break
      length += bytesRead
    }
    if (length > MAX_FILE_BYTES) return { ok: false, errors: [{ filename, path: [], code: 'limit', message: `File exceeds ${MAX_FILE_BYTES} bytes` }] }
    return parser(buffer.subarray(0, length).toString('utf8'), filename)
  } catch (error) {
    if (optional && missing(error)) return { ok: true, value: undefined }
    return { ok: false, errors: [io(filename, error)] }
  } finally {
    await file?.close()
  }
}

/** Discover only immediate definitions. Normalize paths without probing launch targets or executing commands. */
export async function discoverConfiguration(
  selection: ConfigurationDirectory,
  context: { home?: string } = {},
): Promise<DiscoveryResult<DiscoveredConfiguration>> {
  const directory = resolve(selection.directory)
  const errors: DiscoveryDiagnostic[] = []
  try {
    if (!(await stat(directory)).isDirectory()) throw new Error('Expected a configuration directory')
  } catch (error) {
    if (!selection.explicit && missing(error)) return { ok: true, value: { directory, projects: [] } }
    return { ok: false, errors: [io(directory, error)] }
  }
  const configFilename = join(directory, 'config.yaml')
  const config = await readDocument(configFilename, parseConfig, true)
  if (!config.ok) return config
  const roots = new Map<string, string>()
  const localDirectory = join(directory, 'projects')
  try {
    const entries = await readdir(localDirectory, { withFileTypes: true })
    for (const entry of entries.sort((a, b) => compare(a.name, b.name))) {
      const root = join(localDirectory, entry.name)
      if (!entry.isDirectory() && !entry.isSymbolicLink()) continue
      if (entry.isSymbolicLink()) {
        try { if (!(await stat(root)).isDirectory()) continue }
        catch (error) { errors.push(io(root, error)); continue }
      }
      if (!idSchema.allows(entry.name)) {
        errors.push({ filename: root, path: [], code: 'schema', message: 'Invalid project ID; expected [a-z][a-z0-9_-]*' })
      }
      roots.set(entry.name, root)
    }
  } catch (error) {
    if (!missing(error)) errors.push(io(localDirectory, error))
  }
  for (const [id, registration] of Object.entries(config.value?.projects ?? {}).sort(([a], [b]) => compare(a, b))) {
    if (roots.has(id)) {
      errors.push({ filename: configFilename, path: ['projects', id], code: 'duplicate', message: `Duplicate project ID '${id}'; local root: ${roots.get(id)}` })
      continue
    }
    roots.set(id, resolveConfigPath(directory, registration.path, context.home))
  }
  const projects: DiscoveredProject[] = []
  for (const [id, root] of [...roots].sort(([a], [b]) => compare(a, b))) {
    const files: DiscoveredFile[] = []
    try {
      const entries = await readdir(root, { withFileTypes: true })
      const ids = new Map<string, string>()
      for (const entry of entries.sort((a, b) => compare(a.name, b.name))) {
        if (entry.name !== 'commands.yaml' && !entry.name.endsWith('.commands.yaml')) continue
        if (entry.isDirectory()) continue
        const filename = join(root, entry.name)
        const result = await readDocument(filename, parseCommandFile)
        if (!result.ok) { errors.push(...result.errors); continue }
        if (!result.value) continue
        const previous = ids.get(result.value.id)
        if (previous) errors.push({ filename, path: ['id'], code: 'duplicate', message: `Duplicate file ID '${result.value.id}' in project '${id}'; first defined in ${previous}` })
        else ids.set(result.value.id, filename)
        files.push({ filename, document: result.value, paths: resolveFilePaths(filename, result.value, context.home) })
      }
      projects.push({ id, directory: root, files })
    } catch (error) { errors.push(io(root, error)) }
  }
  return errors.length ? { ok: false, errors } : {
    ok: true, value: { directory, ...(config.value ? { config: config.value } : {}), projects },
  }
}

export function formatDiscoveryDiagnostic(error: DiscoveryDiagnostic): string {
  const location = error.line === undefined ? '' : `:${error.line}:${error.column}`
  const field = error.path.length ? ` (${error.path.join('.')})` : ''
  return `${error.filename}${location}${field}: ${error.message}`
}
