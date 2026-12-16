import { constants } from 'node:fs'
import { access, stat } from 'node:fs/promises'
import { delimiter, isAbsolute, resolve } from 'node:path'
import type { CommandPaths } from './paths'

async function usable(path: string, mode: number, directory = false) {
  try {
    const info = await stat(path)
    if (directory ? !info.isDirectory() : !info.isFile()) return false
    await access(path, mode)
    return true
  } catch {
    // A PATH entry may contain supplied input. Never propagate filesystem errors.
    return false
  }
}

/** Check immediately before manual launch, using PATH from the merged target environment. */
export async function checkLaunchPaths({ cwd, executable, script }: CommandPaths, searchPath: string): Promise<void> {
  if (!await usable(cwd, constants.X_OK, true)) throw new Error('Working directory is unavailable')
  if (script && !await usable(script, constants.R_OK)) throw new Error('Script is unavailable')

  if (isAbsolute(executable)) {
    if (await usable(executable, constants.X_OK)) return
  } else {
    for (const entry of searchPath.split(delimiter)) {
      if (await usable(resolve(cwd, entry, executable), constants.X_OK)) return
    }
  }
  throw new Error(script ? 'Interpreter is unavailable' : 'Executable is unavailable')
}
