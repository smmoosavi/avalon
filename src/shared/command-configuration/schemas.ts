import { scope, type } from 'arktype'
import type { LayoutSize } from '../command-layout/types'

export const idSchema = type.string.matching(/^[a-z][a-z0-9_-]*(?![\s\S])/)
export const launchStringSchema = type.string.matching(/^[^\0]*$/)
const nonempty = launchStringSchema.atLeastLength(1)
const relativePath = nonempty.narrow(value => !value.startsWith('/') && !value.startsWith('~'))
const finite = type.number.narrow(Number.isFinite)
const gap = finite.atLeast(0).default(8)
const index = type.number.divisibleBy(1).atLeast(1).atMost(Number.MAX_SAFE_INTEGER)
const orientation = type.enumerated('horizontal', 'vertical')

/** Shares the renderer's LayoutSize type; no arbitrary CSS expressions. */
export const layoutSizeSchema = type.string.matching(/^(?:\d+(?:\.\d+)?|\.\d+)(?:px|%|fr)(?![\s\S])/)
  .narrow((value): value is LayoutSize => Number.isFinite(Number.parseFloat(value)) &&
    (!value.endsWith('fr') || Number.parseFloat(value) > 0))
export const wrapperSchema = type({ type: type.unit('panel') }).or(type({
  type: type.unit('withTitle'), options: { title: launchStringSchema },
})).onDeepUndeclaredKey('reject')
const node = { id: idSchema, 'wrap?': wrapperSchema.array() }
const commandReference = type({ commandId: idSchema }).onUndeclaredKey('reject').or(
  type({ 'projectId?': idSchema, fileId: idSchema, commandId: idSchema }).onUndeclaredKey('reject'),
)

// Scope names are the recursive edges; leaf constraints use fluent ArkType.
const nodes = {
  node: 'viewer | stack | grid | tabs',
  viewer: { ...node, type: type.unit('viewer'), kind: type.unit('command'), options: commandReference },
  stack: { ...node, type: type.unit('stack'), options: { direction: orientation, gap },
    items: [{ size: layoutSizeSchema, content: 'content' }, '[]'] },
  grid: { ...node, type: type.unit('grid'), options: {
    columns: layoutSizeSchema.array().atLeastLength(1), rows: layoutSizeSchema.array().atLeastLength(1), gap,
  }, items: [{ column: index, row: index, columnSpan: index.default(1), rowSpan: index.default(1), content: 'content' }, '[]'] },
  tabs: { ...node, type: type.unit('tabs'), options: { label: launchStringSchema, orientation },
    items: [{ id: idSchema, label: launchStringSchema, content: 'content' }, '[]'] },
} as const
const layoutOptions = { 'height?': layoutSizeSchema.or(finite.atLeast(0)) }
const layouts = scope({ ...nodes, content: 'node' }).export()
export const commandLayoutSchema = layouts.node.and(layoutOptions).onDeepUndeclaredKey('reject')

export const referenceSchema = type({ ref: idSchema }).onUndeclaredKey('reject')
const source = scope({ ...nodes, content: 'node | reference', reference: referenceSchema }).export()
export const inlineSchema = source.node.onDeepUndeclaredKey('reject')
export const fragmentSchema = source.node.omit('id').onDeepUndeclaredKey('reject')
export const layoutSourceSchema = type({
  root: source.content,
  ...layoutOptions,
  'fragments?': type({ '[string]': fragmentSchema }).narrow(value => !Array.isArray(value)),
}).onDeepUndeclaredKey('reject')
export type CommandLayout = typeof commandLayoutSchema.infer

export const inputRefSchema = type({ input: idSchema }).onUndeclaredKey('reject')
export const valueSchema = launchStringSchema.or(inputRefSchema)
export const inputSchema = type({ label: nonempty, secret: type.boolean.default(false) }).onUndeclaredKey('reject')
export const runSchema = type({ shell: nonempty }).onUndeclaredKey('reject').or(type({
  executable: nonempty, args: valueSchema.array().default(() => []),
}).onUndeclaredKey('reject')).or(type({
  script: relativePath, interpreter: nonempty, args: valueSchema.array().default(() => []),
}).onUndeclaredKey('reject')).onDeepUndeclaredKey('reject')
export const commandSchema = type({
  'title?': launchStringSchema, 'cwd?': nonempty, 'sudo?': type.boolean, 'root?': type.boolean, run: runSchema,
  'inputs?': type({ '[string]': inputSchema }).narrow(value => !Array.isArray(value)),
  'env?': type({ '[string]': valueSchema }).narrow(value => !Array.isArray(value)),
}).onDeepUndeclaredKey('reject')
export const commandFileSchema = type({
  version: type.unit(1), id: idSchema, 'title?': launchStringSchema, 'cwd?': nonempty,
  'commands?': type({ '[string]': commandSchema }).narrow(value => !Array.isArray(value)), 'layout?': layoutSourceSchema,
}).onDeepUndeclaredKey('reject')
export const configSchema = type({
  version: type.unit(1), projects: type({ '[string]': type({ path: nonempty }).onUndeclaredKey('reject') }).narrow(value => !Array.isArray(value)).default(() => ({})),
}).onDeepUndeclaredKey('reject')

export type InputRef = typeof inputRefSchema.infer
export type Value = typeof valueSchema.infer
export type Input = typeof inputSchema.infer
export type Run = typeof runSchema.infer
export type Command = typeof commandSchema.infer
export type CommandFile = typeof commandFileSchema.infer
export type Config = typeof configSchema.infer

export const definitionIdentitySchema = type({
  directory: launchStringSchema.atLeastLength(1),
  projectId: idSchema, fileId: idSchema, commandId: idSchema,
}).onUndeclaredKey('reject')
export type DefinitionIdentity = typeof definitionIdentitySchema.infer
