import { TRPCError } from '@trpc/server'
import type { CommandPaths } from '../../shared/command-configuration'
import { checkLaunchPaths } from '../configuration/launch-paths'
import type { StartCommand } from './manager'
import { prepareAskpass } from './askpass'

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
  const hidden = new Set(redact?.args)
  const privateEnv = new Set(redact?.env)
  return {
    ...prepareProcess({ executable, cwd, script }, input),
    metadata: {
      executable, cwd, sudo: input.sudo, root: input.root,
      args: args.map((value, index) => hidden.has(index) ? '[redacted]' : value),
      env: Object.fromEntries(Object.entries(env).map(([name, value]) => [name, privateEnv.has(name) ? '[redacted]' : value])),
    },
  }
}

type ProcessLaunch = {
  argv: string[]
  cwd: string
  environment: NodeJS.ProcessEnv
  spawnError?: string
  cleanup?: () => void
  killOnFailure?: boolean
}

function prepareProcess(paths: CommandPaths, { args = [], env = {}, root, sudo, label }: StartCommand): ProcessLaunch {
  if (root && (sudo || Object.keys(env).length)) invalid('Root commands cannot use sudo or env overrides.')
  const { cwd } = paths
  try {
    if (root) {
      const program = checkLaunchPaths(paths, '/usr/sbin:/usr/bin:/sbin:/bin')
      return {
        argv: ['/usr/bin/pkexec', '--disable-internal-agent', program, ...args],
        cwd, environment: process.env,
        spawnError: 'Could not start Polkit. Check /usr/bin/pkexec and the working directory.',
      }
    }

    const environment = { ...process.env, ...env }
    const program = checkLaunchPaths(paths, environment.PATH ?? '/usr/bin:/bin')
    if (!sudo) return { argv: [program, ...args], cwd, environment }

    const backendCwd = process.cwd()
    const auth = checkLaunchPaths({ executable: 'sudo', cwd: backendCwd }, process.env.PATH ?? '/usr/bin:/bin')
    const helper = prepareAskpass()
    return {
      argv: [process.execPath, '--no-env-file', '-e', authenticate, '--', auth, helper?.path ?? '',
        label ?? paths.executable, cwd, JSON.stringify(env), program, ...args],
      cwd: backendCwd, environment: process.env,
      cleanup: helper?.cleanup,
      // Failed authentication can leave helper descendants holding the PTY open.
      killOnFailure: true,
    }
  } catch (error) {
    invalid(error instanceof Error ? error.message : 'Check the working directory and executable.')
  }
}

// Fixed source. Bun owns the PTY until execve replaces it, preserving the leader
// and terminal. Keep target overrides out of both Bun startup and sudo.
const authenticate = `
  const [, sudo, helper, title, cwd, overrides, program, ...args] = process.argv
  try {
    const auth = Bun.spawn([sudo, '-A', 'true'], {
      env: helper ? { ...process.env, SUDO_ASKPASS: helper, COMMAND_CENTER_SUDO_TITLE: title } : process.env,
      stdin: 'inherit', stdout: 'inherit', stderr: 'inherit',
    })
    if (await auth.exited !== 0) throw new Error()
  } catch {
    console.error('Sudo authentication failed or was cancelled. Check the graphical askpass helper or set SUDO_ASKPASS before starting Command Center.')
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
