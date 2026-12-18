import { accessSync, constants, mkdtempSync, readFileSync, rmdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'

const zenity = '/usr/bin/zenity'

export function prepareAskpass(
  readConfig = () => readFileSync('/etc/sudo.conf', 'utf8'),
  executable = (path: string) => Bun.which(path) !== null,
): { path: string; cleanup: () => void } | undefined {
  if (process.platform !== 'linux' || process.env.SUDO_ASKPASS) return
  try {
    // Let sudo interpret its own helper configuration, including an explicit disable.
    if (/^[ \t]*Path[ \t]+askpass\b/im.test(readConfig())) return
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') return
  }
  if (!executable(zenity)) return

  // sudo accepts a single executable path. Zenity writes straight to sudo's pipe.
  let directory: string
  try {
    directory = mkdtempSync(resolve(tmpdir(), 'command-center-askpass-'))
  } catch {
    return
  }
  const path = resolve(directory, 'askpass')
  const cleanup = () => {
    try {
      rmSync(path, { force: true })
      rmdirSync(directory)
    } catch {
      // Cleanup must not prevent the command from reporting its exit.
    }
  }
  try {
    writeFileSync(path, `#!/bin/sh
exec ${zenity} --password --title="Command Center — sudo: $COMMAND_CENTER_SUDO_TITLE"
`, { mode: 0o700, flag: 'wx' })
    accessSync(path, constants.X_OK)
    return { path, cleanup }
  } catch {
    // sudo can still use cached credentials or passwordless access.
    cleanup()
  }
}
