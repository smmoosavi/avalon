/** JSON data only: finite numbers, dense arrays, and plain objects. */
export type JsonValue = null | boolean | number | string | readonly JsonValue[] | { readonly [key: string]: JsonValue }
export type JsonPath = readonly (string | number)[]
export interface JsonHoverTarget {
  readonly path: JsonPath
  readonly kind: 'key' | 'value' | 'array-item'
  /** Associated property/item value, including when hovering its key. */
  readonly value: JsonValue
  /** True on a JSON token; false in leading/trailing whitespace beside it. */
  readonly exact: boolean
  /** Inclusive, 1-based range of this key or value. */
  readonly startLine: number
  readonly endLine: number
}
export interface JsonToken {
  text: string
  syntax: 'key' | 'string' | 'number' | 'boolean' | 'null' | 'punctuation' | 'space'
  target?: JsonHoverTarget
}

/** Deterministic two-space JSON, preserving JavaScript object enumeration order. */
export function formatJson(value: JsonValue): JsonToken[][] {
  const lines: JsonToken[][] = [[]]
  const ancestors = new Set<object>()
  const emit = (text: string, syntax: JsonToken['syntax'], target?: JsonHoverTarget) => {
    lines[lines.length - 1]!.push({ text, syntax, target })
  }
  const newline = (depth: number) => { lines.push([]); emit('  '.repeat(depth), 'space') }
  const visit = (item: JsonValue, path: JsonPath, kind: JsonHoverTarget['kind'], depth: number) => {
    const target = { path, kind, value: item, exact: true, startLine: lines.length, endLine: lines.length }
    if (item === null) emit('null', 'null', target)
    else if (typeof item === 'string') emit(JSON.stringify(item), 'string', target)
    else if (typeof item === 'boolean') emit(String(item), 'boolean', target)
    else if (typeof item === 'number' && Number.isFinite(item)) emit(JSON.stringify(item), 'number', target)
    else if (typeof item === 'object') {
      const array = Array.isArray(item)
      if (ancestors.has(item) || (!array && Object.getPrototypeOf(item) !== Object.prototype && Object.getPrototypeOf(item) !== null)) {
        throw new TypeError('JsonViewer requires acyclic JSON data with plain objects')
      }
      ancestors.add(item)
      const keys = array ? Array.from({ length: item.length }, (_, i) => i) : Object.keys(item)
      emit(array ? '[' : '{', 'punctuation', target)
      keys.forEach((key, index) => {
        const descriptor = Object.getOwnPropertyDescriptor(item, key)
        if (!descriptor || !('value' in descriptor)) throw new TypeError('JsonViewer requires dense data without getters')
        const child = descriptor.value as JsonValue
        const childPath = [...path, key]
        newline(depth + 1)
        if (!array) {
          emit(JSON.stringify(key), 'key', { path: childPath, kind: 'key', value: child, exact: true, startLine: lines.length, endLine: lines.length })
          emit(':', 'punctuation'); emit(' ', 'space')
        }
        visit(child, childPath, array ? 'array-item' : 'value', depth + 1)
        if (index < keys.length - 1) emit(',', 'punctuation')
      })
      if (keys.length) newline(depth)
      emit(array ? ']' : '}', 'punctuation', target)
      target.endLine = lines.length
      ancestors.delete(item)
    } else throw new TypeError('JsonViewer requires JSON values and finite numbers')
  }
  visit(value, [], 'value', 0)
  return lines
}
