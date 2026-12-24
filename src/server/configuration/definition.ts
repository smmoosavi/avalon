import { TRPCError } from '@trpc/server'
import { type } from 'arktype'
import { definitionIdentitySchema, findDefinition, launchStringSchema, type Value } from '../../shared/command-configuration'
import type { CommandManager } from '../commands/manager'
import type { ActiveConfiguration } from './active'

const request = type({
  definition: definitionIdentitySchema,
  'size?': type({ cols: '1 <= number.integer <= 1000', rows: '1 <= number.integer <= 1000' }).onUndeclaredKey('reject'),
  revision: type('string.uuid'),
  inputs: type({ '[string]': launchStringSchema }).narrow(value => !Array.isArray(value)),
}).onUndeclaredKey('reject')

export function parseLaunch(value: unknown) {
  if (!request.allows(value)) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid definition launch request.' })
  return value
}

export function launchDefinition(snapshot: ActiveConfiguration['current'], commands: CommandManager,
  { definition, revision, inputs, size }: typeof request.infer) {
  if (revision !== snapshot.revision) {
    throw new TRPCError({ code: 'CONFLICT', message: 'Configuration changed. Refresh definitions and supply fresh inputs.' })
  }
  const target = findDefinition(snapshot, definition)
  if (!target) throw new TRPCError({ code: 'NOT_FOUND', message: 'Command definition not found.' })
  const { file, command } = target
  const required = Object.keys(command.inputs ?? {})
  if (required.length !== Object.keys(inputs).length || required.some(key => !Object.hasOwn(inputs, key))) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Supply exactly the declared command inputs.' })
  }

  const paths = file.paths.commands[definition.commandId]
  const { run } = command
  const values: Value[] = 'shell' in run ? ['-c', run.shell] : paths.script ? [paths.script, ...run.args] : run.args
  const resolve = (value: Value) => typeof value === 'string' ? value : inputs[value.input]
  const entries = Object.entries(command.env ?? {})
  return commands.start({
    ...size,
    executable: paths.executable, cwd: paths.cwd, label: command.title, sudo: command.sudo, root: command.root,
    args: values.map(resolve),
    env: Object.fromEntries(entries.map(([name, value]) => [name, resolve(value)])),
    redact: {
      args: values.flatMap((value, index) => typeof value === 'string' ? [] : [index]),
      env: entries.flatMap(([name, value]) => typeof value === 'string' ? [] : [name]),
    },
  }, { definition, revision: snapshot.revision, script: paths.script })
}
