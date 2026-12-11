import { Composer, isAlias, isMap, isNode, isScalar, isSeq, Lexer, LineCounter, Parser } from 'yaml'
import type { Document, Node } from 'yaml'
import {
  MAX_DEPTH, MAX_FILE_BYTES, MAX_NODES, validateCommandFile, validateConfig,
} from './validation'
import type { Diagnostic, FieldPath, Result } from './validation'

export const MAX_ALIASES = 100
const jsonTags = new Set(['str', 'int', 'float', 'bool', 'null', 'map', 'seq'].map(tag => `tag:yaml.org,2002:${tag}`))
const pathKey = (path: FieldPath) => JSON.stringify(path)

/** Parse one bounded YAML 1.2 document, then validate without filesystem or execution effects. */
function parse<T>(text: string, filename: string, validate: (value: unknown, filename: string) => Result<T>): Result<T> {
  const lines = new LineCounter()
  lines.addNewLine(0)
  const diagnostic = (code: Diagnostic['code'], message: string, path: FieldPath = [], offset?: number): Diagnostic => ({
    filename, path, code, message,
    ...(offset === undefined ? {} : { line: lines.linePos(offset).line, column: lines.linePos(offset).col }),
  })
  if (text.length > MAX_FILE_BYTES || new TextEncoder().encode(text).byteLength > MAX_FILE_BYTES) return {
    ok: false, errors: [diagnostic('limit', `File exceeds ${MAX_FILE_BYTES} bytes`)],
  }
  const locations = new Map<string, number>()
  try {
    // Use the library lexer/parser, rather than scanning YAML with a second grammar.
    // Stop oversized CST stacks before the composer recursively builds AST nodes.
    const parser = new Parser(lines.addNewLine)
    const composer = new Composer({
      version: '1.2', schema: 'core', merge: false, uniqueKeys: false,
      strict: true, prettyErrors: false, resolveKnownTags: false,
    })
    let lexemes = 0
    const documents: Document.Parsed[] = []
    for (const lexeme of new Lexer().lex(text)) {
      if (++lexemes > MAX_NODES * 16) return { ok: false, errors: [diagnostic('limit', 'YAML token limit exceeded', [], parser.offset)] }
      for (const token of parser.next(lexeme)) documents.push(...composer.next(token))
      if (parser.stack.length > MAX_DEPTH + 2) return {
        ok: false, errors: [diagnostic('limit', 'YAML nesting limit exceeded', [], parser.offset)],
      }
      if (documents.length > 1) break
    }
    if (documents.length <= 1) {
      for (const token of parser.end()) documents.push(...composer.next(token))
      documents.push(...composer.end(true, text.length))
    }
    if (documents.length !== 1) return {
      ok: false, errors: [diagnostic('yaml', 'Expected exactly one YAML document', [], documents[1]?.range[0])],
    }
    const doc = documents[0]
    const parseErrors = [...doc.errors, ...doc.warnings]
    if (parseErrors.length) return {
      ok: false, errors: parseErrors.map(error => diagnostic('syntax', error.message, [], error.pos[0])),
    }
    if (doc.directives.yaml.version !== '1.2') return {
      ok: false, errors: [diagnostic('yaml', 'Only YAML 1.2 is supported', [], doc.range[0])],
    }
    let nodes = 0
    let aliases = 0
    const active = new Set<Node>()
    const errors: Diagnostic[] = []
    function walk(node: unknown, path: FieldPath, aliasOffset?: number) {
      if (errors.length) return
      const offset = aliasOffset ?? (isNode(node) ? node.range?.[0] : undefined)
      if (offset !== undefined) locations.set(pathKey(path), offset)
      const fail = (code: Diagnostic['code'], message: string) => errors.push(diagnostic(code, message, path, offset))
      if (++nodes > MAX_NODES || path.length > MAX_DEPTH) { fail('limit', 'Document exceeds node or nesting limit'); return }
      if (!isNode(node)) return // Missing values become null and are rejected by the schema as appropriate.
      if (active.has(node)) { fail('limit', 'Cyclic aliases are not supported'); return }
      if (node.tag && !jsonTags.has(node.tag)) { fail('yaml', 'Custom and non-JSON tags are not supported'); return }
      active.add(node)
      if (isAlias(node)) {
        if (++aliases > MAX_ALIASES) { fail('limit', 'Alias limit exceeded'); return }
        const target = node.resolve(doc)
        if (!target) { fail('yaml', 'Unresolved alias'); return }
        walk(target, path, offset)
      } else if (isMap(node)) {
        const keys = new Set<string>()
        for (const pair of node.items) {
          if (errors.length) break
          if (!isScalar(pair.key) || typeof pair.key.value !== 'string') { fail('yaml', 'Mapping keys must be strings'); break }
          if (keys.has(pair.key.value)) {
            errors.push(diagnostic('yaml', 'Map keys must be unique', [...path, pair.key.value], aliasOffset ?? pair.key.range?.[0]))
            break
          }
          keys.add(pair.key.value)
          if (pair.key.tag && !jsonTags.has(pair.key.tag)) { fail('yaml', 'Custom and non-JSON tags are not supported'); break }
          if (pair.key.value === '<<') { fail('yaml', 'Merge keys are not supported'); break }
          walk(pair.value, [...path, pair.key.value], aliasOffset)
        }
      } else if (isSeq(node)) {
        node.items.forEach((item, index) => walk(item, [...path, index], aliasOffset))
      } else if (isScalar(node)) {
        const value: unknown = node.value
        if (typeof value === 'number' && !Number.isFinite(value)) fail('yaml', 'Non-finite numbers are not JSON-compatible')
      }
      active.delete(node)
    }
    walk(doc.contents, [])
    if (errors.length) return { ok: false, errors }
    // The AST walk already budgets expanded nodes/aliases and rejects cycles.
    // Disable the library's different alias heuristic to keep one authoritative limit.
    const value: unknown = doc.toJS({ maxAliasCount: -1 })
    const result = validate(value, filename)
    if (result.ok) return result
    return { ok: false, errors: result.errors.map(error => {
      let path = error.path
      while (!locations.has(pathKey(path)) && path.length) path = path.slice(0, -1)
      const offset = locations.get(pathKey(path))
      return { ...error, ...(offset === undefined ? {} : { line: lines.linePos(offset).line, column: lines.linePos(offset).col }) }
    }) }
  } catch (error) {
    // Parser exceptions have no guaranteed source mapping. Never use JS stack positions.
    return { ok: false, errors: [diagnostic(error instanceof RangeError ? 'limit' : 'yaml',
      error instanceof RangeError ? 'YAML nesting limit exceeded' : 'Unable to convert YAML within the supported limits',
      [])] }
  }
}

export const parseConfig = (text: string, filename: string) => parse(text, filename, validateConfig)
export const parseCommandFile = (text: string, filename: string) => parse(text, filename, validateCommandFile)
