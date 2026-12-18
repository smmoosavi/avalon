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
  await writeFile(join(directory, 'commands.toml'), `version = 1
id = "site"
cwd = "../../source"
commands.serve.run = { script = "serve.sh", interpreter = "./interpreter" }
commands.build.run.executable = "build"
`)
  const result = await discoverConfiguration({ directory: root, explicit: true })
  if (!result.ok) throw new Error(JSON.stringify(result.errors))
  const { serve, build } = result.value.projects[0].files[0].paths.commands
  const check = () => checkLaunchPaths(serve, '/bin')
  expect(check).toThrow('Working directory')
  const source = join(root, 'source')
  await mkdir(source)
  expect(check).toThrow('Script')
  await writeFile(join(directory, 'serve.sh'), 'echo test', { mode: 0o600 })
  expect(check).toThrow('Interpreter')
  await writeFile(join(source, 'interpreter'), '', { mode: 0o700 })
  check()
  expect(() => checkLaunchPaths(build, 'bin')).toThrow('Executable')
})

test('bare names use only the merged PATH, skipping directories and non-executable files', async () => {
  const paths = { cwd: root, executable: 'sh' }
  await mkdir(join(root, 'sh'))
  await mkdir(join(root, 'bin'))
  const target = join(root, 'bin/sh')
  await writeFile(target, '', { mode: 0o600 })
  expect(() => checkLaunchPaths(paths, ':bin')).toThrow('Executable')
  await chmod(target, 0o700)
  checkLaunchPaths(paths, ':bin')
  checkLaunchPaths(paths, join(root, 'bin'))
  expect(() => checkLaunchPaths({ ...paths, executable: root }, '/bin')).toThrow('Executable')
})
