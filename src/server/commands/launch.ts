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
  let sudo: string | undefined
  try {
    program = checkLaunchPaths({ executable, cwd, script }, environment.PATH ?? '/usr/bin:/bin')
    if (input.sudo === 'askpass') {
      sudo = checkLaunchPaths({ executable: 'sudo', cwd: process.cwd() }, process.env.PATH ?? '/usr/bin:/bin')
    }
  } catch (error) {
    invalid(error instanceof Error ? error.message : 'Check the working directory and executable.')
  }
  const hidden = new Set(redact?.args)
  const privateEnv = new Set(redact?.env)
  return {
    argv: sudo
      ? [process.execPath, '--no-env-file', '-e', authenticate, '--', sudo, cwd, JSON.stringify(env), program, ...args]
      : [program, ...args],
    cwd: sudo ? process.cwd() : cwd,
    environment: sudo ? process.env : environment,
    metadata: {
      executable, cwd, sudo: input.sudo,
      args: args.map((value, index) => hidden.has(index) ? '[redacted]' : value),
      env: Object.fromEntries(Object.entries(env).map(([name, value]) => [name, privateEnv.has(name) ? '[redacted]' : value])),
    },
  }
}

// Fixed source. Bun owns the PTY until execve replaces it, preserving the leader
// and terminal. Keep target overrides out of both Bun startup and sudo.
const authenticate = `
  const [, sudo, cwd, overrides, program, ...args] = process.argv
  try {
    const auth = Bun.spawn([sudo, '-A', 'true'], {
      stdin: 'inherit', stdout: 'inherit', stderr: 'inherit',
    })
    if (await auth.exited !== 0) throw new Error()
  } catch {
    console.error('Sudo authentication failed or was cancelled. Check the graphical askpass helper.')
    process.exit(1)
  }
  try {
    process.chdir(cwd)
    process.execve(program, [program, ...args], { ...process.env, ...JSON.parse(overrides) })
  } catch {
    console.error('Could not launch command after authentication.')
    process.exit(1)
  }
`
