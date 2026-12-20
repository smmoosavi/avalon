import { commandLayoutSchema, idSchema } from './schemas'
import type { CommandLayout, layoutSourceSchema } from './schemas'
import type { Diagnostic, FieldPath, Result } from './validation'
import { MAX_DEPTH, MAX_NODES } from './limits'

type Edge = { ref: string; path: FieldPath }
const declaration = (name: string) => ['layout', 'fragments', name]
const formatPath = (path: FieldPath) => path.map(part => typeof part === 'number' ? `[${part}]` : '.' + part).join('').slice(1)

// Chains of shallow declarations can be much longer than the source nesting limit.
function findCycle(graph: Map<string, Edge[]>) {
  const done = new Set<string>()
  const active = new Set<string>()
  for (const name of graph.keys()) {
    if (done.has(name)) continue
    const stack = [{ name, next: 0 }]
    while (stack.length) {
      const frame = stack[stack.length - 1]
      active.add(frame.name)
      const edge = graph.get(frame.name)![frame.next++]
      if (!edge) {
        active.delete(frame.name)
        done.add(frame.name)
        stack.pop()
      } else if (active.has(edge.ref)) {
        const cycle = stack.slice(stack.findIndex(entry => entry.name === edge.ref)).map(entry => entry.name)
        return { path: edge.path, message: 'Fragment cycle: ' + [...cycle, edge.ref].join(' → ') }
      } else if (!done.has(edge.ref)) {
        stack.push({ name: edge.ref, next: 0 })
      }
    }
  }
}

export function resolveLayout(
  { root, height, fragments = {} }: typeof layoutSourceSchema.infer, filename: string,
): Result<CommandLayout> {
  const errors: Diagnostic[] = []
  const add = (path: FieldPath, message: string, code: Diagnostic['code'] = 'schema') =>
    errors.push({ filename, path, message, code })
  const ids = new Set<string>()
  const graph = new Map<string, Edge[]>()

  function check(node: typeof layoutSourceSchema.infer.root, path: FieldPath, edges: Edge[], idPath = [...path, 'id']) {
    if ('ref' in node) {
      const refPath = [...path, 'ref']
      if (!Object.hasOwn(fragments, node.ref)) add(refPath, `Unknown fragment "${node.ref}"`, 'reference')
      else edges.push({ ref: node.ref, path: refPath })
      return
    }
    if (ids.has(node.id)) add(idPath, 'Duplicate layout node ID')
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
      check(item.content, [...itemPath, 'content'], edges)
    })
  }
  const rootPath = ['layout', 'root']
  check(root, rootPath, [])
  for (const [name, fragment] of Object.entries(fragments)) {
    const path = declaration(name)
    if (!idSchema.allows(name)) add(path, 'Invalid fragment ID')
    const edges: Edge[] = []
    check({ ...fragment, id: name }, path, edges, path)
    graph.set(name, edges)
  }
  const cycle = findCycle(graph)
  if (cycle) add(cycle.path, cycle.message, 'reference')
  if (errors.length) return { ok: false, errors }

  // Count every resolved value (including defaults) at its destination depth,
  // while retaining the original source path for each diagnostic.
  const used = new Map<string, FieldPath>()
  let count = 0
  function expand(value: unknown, path: FieldPath, depth: number): unknown {
    if (errors.length) return
    if (depth > MAX_DEPTH || ++count > MAX_NODES) {
      add(path, 'Resolved layout exceeds node or nesting limit', 'limit')
      return
    }
    if (Array.isArray(value)) return value.map((child, i) => expand(child, [...path, i], depth + 1))
    if (typeof value !== 'object' || value === null) return value
    let node = value
    if ('ref' in value && typeof value.ref === 'string') {
      const { ref } = value
      const first = used.get(ref)
      if (first) {
        add([...path, 'ref'], `Fragment "${ref}" already used at ${formatPath(first)}`, 'reference')
        return
      }
      used.set(ref, [...path, 'ref'])
      path = declaration(ref)
      node = { ...fragments[ref], id: ref }
    }
    const expanded = Object.fromEntries(Object.entries(node).map(([key, child]) =>
      [key, expand(child, [...path, key], depth + 1)]))
    if (depth === 1 && height !== undefined) expanded.height = expand(height, ['layout', 'height'], 2)
    return expanded
  }
  const layout = expand(root, rootPath, 1)
  return errors.length ? { ok: false, errors } : { ok: true, value: commandLayoutSchema.assert(layout) }
}
