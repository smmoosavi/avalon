import { type, type ArkError } from 'arktype'
import {
  commandFileSchema, configSchema, fragmentSchema, idSchema, inlineSchema,
  layoutSourceSchema, referenceSchema, runSchema, wrapperSchema,
} from './schemas'
import { MAX_DEPTH, MAX_NODES } from './limits'
import { resolveLayout } from './fragments'
import type { CommandLayout } from './schemas'

export type FieldPath = (string | number)[]
export interface Diagnostic {
  filename: string
  path: FieldPath
  code: 'syntax' | 'schema' | 'reference' | 'geometry' | 'limit'
  message: string
  /** One-based, only when supplied by the parser. */
  line?: number
  column?: number
}
export type Result<T> = { ok: true; value: T } | { ok: false; errors: Diagnostic[] }
export const MAX_FILE_BYTES = 1024 * 1024
export { MAX_DEPTH, MAX_NODES } from './limits'

/** Bounds work on already parsed values; this cannot bound the native parser's allocations. */
export function inspectJson(value: unknown, filename: string): Diagnostic[] {
  let count = 0
  const ancestors = new Set<object>()
  const errors: Diagnostic[] = []
  function visit(value: unknown, path: FieldPath) {
    if (errors.length) return
    const fail = (message: string, code: Diagnostic['code'] = 'limit') => errors.push({ filename, path, code, message })
    if (++count > MAX_NODES || path.length > MAX_DEPTH) { fail('Document exceeds node or nesting limit'); return }
    if (value === null || typeof value === 'string' || typeof value === 'boolean') return
    if (typeof value === 'number') {
      if (!Number.isFinite(value)) fail('Expected a finite number', 'schema')
      return
    }
    if (typeof value !== 'object') { fail('Expected JSON-compatible values', 'schema'); return }
    if (!Array.isArray(value) && Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null) {
      fail('Expected JSON-compatible values. Quote dates and times to use them as strings.', 'schema')
      return
    }
    if (ancestors.has(value)) { fail('Cyclic values are not supported'); return }
    ancestors.add(value)
    for (const [key, child] of Object.entries(value)) {
      visit(child, [...path, Array.isArray(value) ? Number(key) : key])
      if (errors.length) break
    }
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
export type ValidatedCommandFile = Omit<typeof normalizedCommandFileSchema.infer, 'layout'> & { layout?: CommandLayout }
export type ValidatedConfig = typeof configSchema.infer

const runBranches = {
  executable: runSchema.extract({ executable: type.unknown }),
  shell: runSchema.extract({ shell: type.unknown }),
  script: runSchema.extract({ script: type.unknown }),
}

function schemaErrors(errors: type.errors, filename: string, prefix: FieldPath = []): Diagnostic[] {
  return [...errors].flatMap((error: ArkError): Diagnostic[] => {
    const path = [...prefix, ...error.path.map(key => typeof key === 'number' ? key : String(key))]
    if (path.length === 4 && path[0] === 'layout' && path[1] === 'fragments' && path[3] === 'id') {
      return [{ filename, path, code: 'schema', message: 'Remove this field. The fragment name supplies the ID.' }]
    }
    if (error.code === 'union' && typeof error.data === 'object' && error.data !== null) {
      const data = error.data as Record<string, unknown>
      let selected
      if (path.length === 3 && path[0] === 'commands' && path[2] === 'run') {
        const forms = (Object.keys(runBranches) as (keyof typeof runBranches)[]).filter(key => Object.hasOwn(data, key))
        if (forms.length === 1) selected = runBranches[forms[0]]
      } else if (path[0] === 'layout' && path.at(-3) === 'items' && path.at(-1) === 'content' && Object.hasOwn(data, 'ref')) {
        selected = referenceSchema
      } else if (path[0] === 'layout' && typeof data.type === 'string') {
        const isWrapper = path.at(-2) === 'wrap' && typeof path.at(-1) === 'number'
        if (isWrapper) {
          if (['panel', 'withTitle'].includes(data.type)) selected = wrapperSchema.extract({ type: type.unit(data.type) })
        } else if (['viewer', 'stack', 'grid', 'tabs'].includes(data.type)) {
          const schema = path.length === 1 ? layoutSourceSchema
            : path.length === 3 && path[1] === 'fragments' ? fragmentSchema : inlineSchema
          selected = schema.extract({ type: type.unit(data.type) })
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
  const { layout, ...file } = result
  const add = (path: FieldPath, message: string, code: Diagnostic['code'] = 'schema') => errors.push({ filename, path, message, code })
  const checkId = (id: string, path: FieldPath) => { if (!idSchema.allows(id)) add(path, 'Invalid ID; expected [a-z][a-z0-9_-]*') }
  if (!layout && !Object.keys(file.commands).length) add(['commands'], 'Provide at least one command or a layout')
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
  if (layout) {
    const resolved = resolveLayout(layout, filename)
    if (!resolved.ok) errors.push(...resolved.errors)
    else if (!errors.length) return { ok: true, value: { ...file, layout: resolved.value } }
  }
  return errors.length ? { ok: false, errors } : { ok: true, value: file }
}
