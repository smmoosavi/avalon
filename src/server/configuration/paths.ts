import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import type { ValidatedCommandFile } from '../../shared/command-configuration'

export function resolveConfigPath(base: string, path: string, home = homedir()) {
  return path.startsWith('~/') ? resolve(join(home, path.slice(2))) : resolve(base, path)
}

export interface CommandPaths {
  cwd: string
  executable: string
  script?: string
}

export function resolveFilePaths(filename: string, document: ValidatedCommandFile, home?: string) {
  const directory = dirname(filename)
  const cwd = resolveConfigPath(directory, document.cwd ?? '.', home)
  const commands = Object.fromEntries(Object.entries(document.commands).map(([id, command]) => {
    const commandCwd = resolve(cwd, command.cwd ?? '.')
    const { run } = command
    const target = 'script' in run ? run.interpreter : 'executable' in run ? run.executable : '/bin/sh'
    const paths: CommandPaths = {
      cwd: commandCwd,
      executable: target.includes('/') ? resolve(commandCwd, target) : target,
      ...('script' in run ? { script: resolve(directory, run.script) } : {}),
    }
    return [id, paths] as const
  }))
  return { cwd, commands }
}
