import { TRPCError } from '@trpc/server'
import { type } from 'arktype'
import { idSchema, launchStringSchema, type Value } from '../../shared/command-configuration'
import type { CommandManager } from '../commands/manager'
import type { ActiveConfiguration } from './active'

const identity = type({
  directory: launchStringSchema.atLeastLength(1),
  projectId: idSchema, fileId: idSchema, commandId: idSchema,
}).onUndeclaredKey('reject')
export type DefinitionIdentity = typeof identity.infer

const request = type({
  definition: identity,
  revision: type('string.uuid'),
  inputs: type({ '[string]': launchStringSchema }).narrow(value => !Array.isArray(value)),
}).onUndeclaredKey('reject')

export function parseLaunch(value: unknown) {
  if (!request.allows(value)) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid definition launch request.' })
  return value
}

export function launchDefinition(snapshot: ActiveConfiguration['current'], commands: CommandManager,
  { definition, revision, inputs }: typeof request.infer) {
  if (revision !== snapshot.revision) {
    throw new TRPCError({ code: 'CONFLICT', message: 'Configuration changed. Refresh definitions and supply fresh inputs.' })
  }
  const { directory, projectId, fileId, commandId } = definition
  const project = snapshot.projects.find(project => project.id === projectId)
  const file = project?.files.find(file => file.document.id === fileId)
  if (directory !== snapshot.directory || !file || !Object.hasOwn(file.document.commands, commandId)) {
    throw new TRPCError({ code: 'NOT_FOUND', message: 'Command definition not found.' })
  }
  const command = file.document.commands[commandId]
  const required = Object.keys(command.inputs ?? {})
  if (required.length !== Object.keys(inputs).length || required.some(key => !Object.hasOwn(inputs, key))) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Supply exactly the declared command inputs.' })
  }

  const paths = file.paths.commands[commandId]
  const { run } = command
  const values: Value[] = 'shell' in run ? ['-c', run.shell] : paths.script ? [paths.script, ...run.args] : run.args
  const resolve = (value: Value) => typeof value === 'string' ? value : inputs[value.input]
  const entries = Object.entries(command.env ?? {})
  return commands.start({
    executable: paths.executable, cwd: paths.cwd, label: command.title, sudo: command.sudo,
    args: values.map(resolve),
    env: Object.fromEntries(entries.map(([name, value]) => [name, resolve(value)])),
    redact: {
      args: values.flatMap((value, index) => typeof value === 'string' ? [] : [index]),
      env: entries.flatMap(([name, value]) => typeof value === 'string' ? [] : [name]),
    },
  }, { definition, revision: snapshot.revision, script: paths.script })
}
