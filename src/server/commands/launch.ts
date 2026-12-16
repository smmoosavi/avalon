import { TRPCError } from '@trpc/server'
import { checkLaunchPaths } from '../configuration/launch-paths'
import type { StartCommand } from './manager'

function invalid(message: string): never {
  throw new TRPCError({ code: 'BAD_REQUEST', message: 'Could not launch command. ' + message })
}

export function prepareLaunch(input: StartCommand, script?: string) {
  const { executable, cwd = process.cwd(), args = [], env = {}, redact } = input
  if (!executable || !cwd || [executable, cwd, ...args, input.label ?? '', script ?? '', ...Object.values(env)]
    .some(value => typeof value !== 'string' || value.includes('\0'))) invalid('Invalid command string.')
  if (Object.keys(env).some(name => !/^[A-Za-z_][A-Za-z0-9_]*$/.test(name) || name === 'SUDO_ASKPASS')) {
    invalid('Invalid or reserved environment name.')
  }
  const environment = { ...process.env, ...env }
  let program: string
  try {
    program = checkLaunchPaths({ executable, cwd, script }, environment.PATH ?? '/usr/bin:/bin')
  } catch (error) {
    invalid(error instanceof Error ? error.message : 'Check the working directory and executable.')
  }
  const hidden = new Set(redact?.args)
  const privateEnv = new Set(redact?.env)
  return {
    argv: [program, ...args],
    cwd,
    environment,
    metadata: {
      executable, cwd,
      args: args.map((value, index) => hidden.has(index) ? '[redacted]' : value),
      env: Object.fromEntries(Object.entries(env).map(([name, value]) => [name, privateEnv.has(name) ? '[redacted]' : value])),
    },
  }
}
