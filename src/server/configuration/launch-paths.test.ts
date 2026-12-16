import { afterEach, beforeEach, expect, test } from 'bun:test'
import { chmod, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { discoverConfiguration } from './discovery'
import { checkLaunchPaths } from './launch-paths'

let root: string
beforeEach(async () => { root = await mkdtemp(join(tmpdir(), 'launch-paths-')) })
afterEach(async () => { await rm(root, { recursive: true, force: true }) })

test('missing launch paths load successfully and are checked afresh on manual launch', async () => {
  const directory = join(root, 'projects/site')
  await mkdir(directory, { recursive: true })
  await writeFile(join(directory, 'commands.yaml'), `version: 1
id: site
cwd: ../../source
commands:
  serve:
    run: { script: serve.sh, interpreter: ./interpreter }
  build:
    run: { executable: build }
`)
  const result = await discoverConfiguration({ directory: root, explicit: true })
  if (!result.ok) throw new Error(JSON.stringify(result.errors))
  const { serve, build } = result.value.projects[0].files[0].paths.commands
  const check = () => checkLaunchPaths(serve, '/bin')
  await expect(check()).rejects.toThrow('Working directory')
  const source = join(root, 'source')
  await mkdir(source)
  await expect(check()).rejects.toThrow('Script')
  await writeFile(join(directory, 'serve.sh'), 'echo test', { mode: 0o600 })
  await expect(check()).rejects.toThrow('Interpreter')
  await writeFile(join(source, 'interpreter'), '', { mode: 0o700 })
  await check()
  await expect(checkLaunchPaths(build, 'bin')).rejects.toThrow('Executable')
})

test('bare names use only the merged PATH, skipping directories and non-executable files', async () => {
  const paths = { cwd: root, executable: 'sh' }
  await mkdir(join(root, 'sh'))
  await mkdir(join(root, 'bin'))
  const target = join(root, 'bin/sh')
  await writeFile(target, '', { mode: 0o600 })
  await expect(checkLaunchPaths(paths, ':bin')).rejects.toThrow('Executable')
  await chmod(target, 0o700)
  await checkLaunchPaths(paths, ':bin')
  await checkLaunchPaths(paths, join(root, 'bin'))
  await expect(checkLaunchPaths({ ...paths, executable: root }, '/bin')).rejects.toThrow('Executable')
})
