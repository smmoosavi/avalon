import { accessSync, constants, statSync } from 'node:fs'
import { delimiter, resolve } from 'node:path'
import type { CommandPaths } from '../../shared/command-configuration'

function usable(path: string, mode: number, directory = false) {
  try {
    const info = statSync(path)
    if (directory ? !info.isDirectory() : !info.isFile()) return false
    accessSync(path, mode)
    return true
  } catch {
    // A PATH entry may contain supplied input. Never propagate filesystem errors.
    return false
  }
}

/** Return the checked program so spawn cannot repeat lookup against the backend PATH. */
export function checkLaunchPaths({ cwd, executable, script }: CommandPaths, searchPath: string): string {
  if (!usable(cwd, constants.X_OK, true)) throw new Error('Working directory is unavailable')
  if (script && !usable(script, constants.R_OK)) throw new Error('Script is unavailable')

  for (const entry of executable.includes('/') ? [''] : searchPath.split(delimiter)) {
    const path = resolve(cwd, entry, executable)
    if (usable(path, constants.X_OK)) return path
  }
  throw new Error(script ? 'Interpreter is unavailable' : 'Executable is unavailable')
}
