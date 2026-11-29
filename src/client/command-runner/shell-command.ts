import type { StartCommand } from '../../server/commands/manager'

/** Explicit non-login POSIX shell; retain the structured API for direct executables. */
export function shellCommand(command: string): StartCommand {
  return { executable: '/bin/sh', args: ['-c', command], label: command }
}
