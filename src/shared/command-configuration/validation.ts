import { type, type ArkError } from 'arktype'
import { commandFileSchema, commandLayoutSchema, configSchema, idSchema, runSchema, wrapperSchema } from './schemas'
import type { CommandLayout } from './schemas'

export type FieldPath = (string | number)[]
export interface Diagnostic {
  filename: string
  path: FieldPath
  code: 'syntax' | 'schema' | 'reference' | 'geometry' | 'limit' | 'yaml'
  message: string
  /** One-based, only when supplied by the parser. */
  line?: number
  column?: number
}
export type Result<T> = { ok: true; value: T } | { ok: false; errors: Diagnostic[] }
export const MAX_FILE_BYTES = 1024 * 1024
export const MAX_DEPTH = 64
export const MAX_NODES = 20_000

/** Bounds work on already parsed values; this cannot bound a YAML parser's allocations. */
export function inspectJson(value: unknown, filename: string): Diagnostic[] {
  let count = 0
  const ancestors = new Set<object>()
  const errors: Diagnostic[] = []
  function visit(value: unknown, path: FieldPath) {
    if (errors.length) return
    const fail = (message: string) => errors.push({ filename, path, code: 'limit', message })
    if (++count > MAX_NODES || path.length > MAX_DEPTH) { fail('Document exceeds node or nesting limit'); return }
    if (value === null || typeof value === 'string' || typeof value === 'boolean') return
    if (typeof value === 'number' && Number.isFinite(value)) return
    if (typeof value !== 'object' || value === null ||
      (!Array.isArray(value) && Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null)) {
      fail('Expected JSON-compatible values'); return
    }
    if (ancestors.has(value)) { fail('Cyclic values are not supported'); return }
    ancestors.add(value)
    for (const [key, child] of Object.entries(value)) visit(child, [...path, Array.isArray(value) ? Number(key) : key])
    ancestors.delete(value)
  }
  visit(value, [])
  return errors
}

const normalizedCommandFileSchema = commandFileSchema.pipe(file => ({
  ...file,
  title: file.title ?? file.id,
  commands: Object.fromEntries(Object.entries(file.commands ?? {}).map(([id, command]) => [id, {
    ...command, title: command.title ?? id,
  }])),
}))
export type ValidatedCommandFile = typeof normalizedCommandFileSchema.infer
export type ValidatedConfig = typeof configSchema.infer

const runBranches = {
  executable: runSchema.extract({ executable: type.unknown }),
  shell: runSchema.extract({ shell: type.unknown }),
  script: runSchema.extract({ script: type.unknown }),
}

function schemaErrors(errors: type.errors, filename: string, prefix: FieldPath = []): Diagnostic[] {
  return [...errors].flatMap((error: ArkError): Diagnostic[] => {
    const path = [...prefix, ...error.path.map(key => typeof key === 'number' ? key : String(key))]
    if (error.code === 'union' && typeof error.data === 'object' && error.data !== null) {
      const data = error.data as Record<string, unknown>
      let selected
      if (path.length === 3 && path[0] === 'commands' && path[2] === 'run') {
        const forms = (Object.keys(runBranches) as (keyof typeof runBranches)[]).filter(key => Object.hasOwn(data, key))
        if (forms.length === 1) selected = runBranches[forms[0]]
      } else if (path[0] === 'layout' && typeof data.type === 'string') {
        const isWrapper = path.at(-2) === 'wrap' && typeof path.at(-1) === 'number'
        if (isWrapper) {
          if (['panel', 'withTitle'].includes(data.type)) selected = wrapperSchema.extract({ type: type.unit(data.type) })
        } else if (['viewer', 'stack', 'grid', 'tabs'].includes(data.type)) {
          selected = commandLayoutSchema.extract({ type: type.unit(data.type) })
        }
      }
      if (selected) {
        const result = selected(error.data)
        if (result instanceof type.errors) return schemaErrors(result, filename, path)
      }
    }
    // Competing alternatives remain one diagnostic instead of simultaneous requirements.
    return [{ filename, path, code: 'schema', message: error.message }]
  })
}

/** Validate an untrusted JSON-like value, without resolving paths or touching disk. */
export function validateConfig(value: unknown, filename: string): Result<ValidatedConfig> {
  const errors = inspectJson(value, filename)
  if (errors.length) return { ok: false, errors }
  const config = configSchema(value)
  if (config instanceof type.errors) return { ok: false, errors: schemaErrors(config, filename) }
  for (const id of Object.keys(config.projects)) {
    if (!idSchema.allows(id)) errors.push({ filename, path: ['projects', id], code: 'schema', message: 'Invalid project ID' })
  }
  return errors.length ? { ok: false, errors } : { ok: true, value: config }
}

/** Validate local IDs/references/geometry and apply defaults; command map order is retained. */
export function validateCommandFile(value: unknown, filename: string): Result<ValidatedCommandFile> {
  const errors = inspectJson(value, filename)
  if (errors.length) return { ok: false, errors }
  const result = normalizedCommandFileSchema(value)
  if (result instanceof type.errors) return { ok: false, errors: schemaErrors(result, filename) }
  const file = result
  const add = (path: FieldPath, message: string, code: Diagnostic['code'] = 'schema') => errors.push({ filename, path, message, code })
  const checkId = (id: string, path: FieldPath) => { if (!idSchema.allows(id)) add(path, 'Invalid ID; expected [a-z][a-z0-9_-]*') }
  if (!file.layout && !Object.keys(file.commands).length) add(['commands'], 'Provide at least one command or a layout')
  for (const [id, command] of Object.entries(file.commands)) {
    const base = ['commands', id]
    checkId(id, base)
    if (command.root && command.sudo) add([...base, 'root'], 'Choose either root or sudo, not both')
    if (command.root && Object.keys(command.env ?? {}).length) {
      add([...base, 'env'], 'Polkit resets the environment. Remove env overrides for root commands.')
    }
    for (const input of Object.keys(command.inputs ?? {})) checkId(input, [...base, 'inputs', input])
    function checkRef(value: string | { input: string }, path: FieldPath) {
      if (typeof value !== 'string' && !Object.hasOwn(command.inputs ?? {}, value.input)) add(path, 'Unknown input reference', 'reference')
    }
    for (const [name, value] of Object.entries(command.env ?? {})) {
      const path = [...base, 'env', name]
      if (!/^[A-Za-z_][A-Za-z0-9_]*(?![\s\S])/.test(name)) add(path, 'Invalid environment variable name')
      if (name === 'SUDO_ASKPASS') add(path, 'Command overrides of SUDO_ASKPASS are not allowed')
      checkRef(value, path)
    }
    if ('args' in command.run) command.run.args.forEach((value, i) => checkRef(value, [...base, 'run', 'args', i]))
  }
  const ids = new Set<string>()
  function layout(node: CommandLayout, path: FieldPath) {
    if (ids.has(node.id)) add([...path, 'id'], 'Duplicate layout node ID')
    ids.add(node.id)
    if (node.type === 'viewer') return
    const tabIds = new Set<string>()
    node.items.forEach((item, i) => {
      const itemPath = [...path, 'items', i]
      if (node.type === 'tabs' && 'id' in item) {
        if (tabIds.has(item.id)) add([...itemPath, 'id'], 'Duplicate tab item ID')
        tabIds.add(item.id)
      }
      if (node.type === 'grid' && 'column' in item) {
        if (item.column + item.columnSpan - 1 > node.options.columns.length) add([...itemPath, 'column'], 'Placement exceeds declared columns', 'geometry')
        if (item.row + item.rowSpan - 1 > node.options.rows.length) add([...itemPath, 'row'], 'Placement exceeds declared rows', 'geometry')
      }
      layout(item.content, [...itemPath, 'content'])
    })
  }
  if (file.layout) layout(file.layout, ['layout'])
  return errors.length ? { ok: false, errors } : { ok: true, value: file }
}
