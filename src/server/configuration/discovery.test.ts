import { afterEach, expect, test } from 'bun:test'
import { mkdir, mkdtemp, rm, stat, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { MAX_FILE_BYTES } from '../../shared/command-configuration'
import { discoverConfiguration, selectConfigurationDirectory } from './discovery'

const temporary: string[] = []
afterEach(async () => { await Promise.all(temporary.splice(0).map(path => rm(path, { recursive: true, force: true }))) })
async function fixture() {
  const root = await mkdtemp(join(tmpdir(), 'configuration-test-'))
  temporary.push(root)
  return root
}
async function write(path: string, text: string) {
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, text)
}
const command = (id: string) => `version = 1\nid = "${id}"\ncommands.test.run.shell = "touch discovery-must-not-execute"\n`
const load = (directory: string, home?: string) => discoverConfiguration({ directory, explicit: true }, { home })

test('resolves XDG, home fallback, relative CLI paths and explicit replacement with isolated defaults', () => {
  const context = { cwd: '/launch', home: '/home/example', env: { XDG_CONFIG_HOME: '/xdg' } }
  expect(selectConfigurationDirectory(undefined, context)).toEqual({ directory: '/xdg/avalon', explicit: false })
  expect(selectConfigurationDirectory(undefined, { ...context, env: {} }).directory).toBe('/home/example/.config/avalon')
  expect(selectConfigurationDirectory(undefined, { ...context, env: { XDG_CONFIG_HOME: '' } }).directory).toBe('/home/example/.config/avalon')
  expect(selectConfigurationDirectory(undefined, { ...context, env: { XDG_CONFIG_HOME: './relative' } }).directory).toBe('/home/example/.config/avalon')
  expect(selectConfigurationDirectory('./custom', context)).toEqual({ directory: '/launch/custom', explicit: true })
  expect(selectConfigurationDirectory('/other', context).directory).toBe('/other')
})

test('absent default and optional config are empty without creating anything; explicit roots must be directories', async () => {
  const root = await fixture()
  const absent = join(root, 'absent')
  expect(await discoverConfiguration({ directory: absent, explicit: false })).toEqual({ ok: true, value: { directory: absent, projects: [] } })
  expect(await stat(absent).catch(() => undefined)).toBeUndefined()
  expect((await load(absent)).ok).toBe(false)
  expect(await load(root)).toEqual({ ok: true, value: { directory: root, projects: [] } })
  await write(join(root, 'file'), 'text')
  for (const explicit of [true, false]) {
    const result = await discoverConfiguration({ directory: join(root, 'file'), explicit })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.errors[0].code).toBe('io')
  }
})

test('ignores legacy YAML filenames with no app configuration or fallback', async () => {
  const root = await fixture()
  await write(join(root, 'config.yaml'), 'invalid')
  for (const name of ['commands.yaml', 'extra.commands.yaml', 'commands.yml']) {
    await write(join(root, 'projects/local', name), 'invalid')
  }
  expect(await load(root)).toEqual({
    ok: true, value: { directory: root, projects: [{ id: 'local', directory: join(root, 'projects/local'), files: [] }] },
  })
})

test('combines local and external projects, both filenames, sorted IDs/filenames, and literal path bases without executing', async () => {
  const root = await fixture()
  const config = join(root, 'config')
  const home = join(root, 'home')
  const absolute = join(root, 'absolute')
  await write(join(config, 'projects/zeta/z.commands.toml'), command('z'))
  await write(join(config, 'projects/zeta/commands.toml'), command('main'))
  await write(join(config, 'projects/zeta/a.commands.toml'), command('a'))
  await write(join(config, 'projects/zeta/nested/commands.toml'), 'invalid')
  await write(join(config, 'projects/zeta/ignored.toml'), 'invalid')
  await write(join(config, 'projects/zeta/archive.commands.toml/commands.toml'), 'invalid')
  await write(join(config, 'projects/not-a-project'), 'ignored')
  await write(join(config, 'relative/commands.toml'), command('relative'))
  await write(join(home, 'external/commands.toml'), command('home'))
  await write(join(absolute, 'commands.toml'), command('absolute'))
  await write(join(config, 'config.toml'), `version = 1
projects.gamma.path = "~//external"
projects.beta.path = "${absolute}"
projects.alpha.path = "./relative"
`)
  const result = await load(config, home)
  expect(result.ok).toBe(true)
  if (!result.ok) throw new Error(JSON.stringify(result.errors))
  expect(result.value.projects.map(p => p.id)).toEqual(['alpha', 'beta', 'gamma', 'zeta'])
  expect(result.value.projects.map(p => p.directory)).toEqual([join(config, 'relative'), absolute, join(home, 'external'), join(config, 'projects/zeta')])
  expect(result.value.projects[3].files.map(f => f.document.id)).toEqual(['a', 'main', 'z'])
  expect(result.value.projects[3].files[0].filename).toBe(join(config, 'projects/zeta/a.commands.toml'))
  expect(result.value.projects[3].files[0].document.commands.test.run).toEqual({ shell: 'touch discovery-must-not-execute' })
  expect(await load(config, home)).toEqual(result)
  expect(await stat(join(config, 'projects/zeta/discovery-must-not-execute')).catch(() => undefined)).toBeUndefined()
})

test('rejects duplicate project IDs, duplicate embedded file IDs, and invalid local IDs', async () => {
  const root = await fixture()
  await write(join(root, 'projects/local/commands.toml'), command('same'))
  await write(join(root, 'projects/local/other.commands.toml'), command('same'))
  await mkdir(join(root, 'projects/Invalid'), { recursive: true })
  await write(join(root, 'config.toml'), 'version = 1\nprojects.local.path = "./elsewhere"\n')
  const result = await load(root)
  expect(result.ok).toBe(false)
  if (result.ok) return
  expect(result.errors.map(e => e.code)).toEqual(['schema', 'duplicate', 'duplicate'])
  expect(result.errors[2].message).toContain('first defined in')
})

test('unavailable external roots, local symlinks, and ordinary IO failures have paths and diagnostics', async () => {
  const root = await fixture()
  await write(join(root, 'file'), 'not a directory')
  await mkdir(join(root, 'projects'))
  await symlink(join(root, 'gone'), join(root, 'projects/broken'))
  await write(join(root, 'config.toml'), 'version = 1\nprojects.absent.path = "missing"\nprojects.file.path = "file"\n')
  const result = await load(root)
  expect(result.ok).toBe(false)
  if (result.ok) return
  expect(result.errors).toHaveLength(3)
  expect(result.errors.every(e => e.code === 'io' && e.filename.startsWith(root))).toBe(true)
})

test('preserves TOML and schema diagnostics for config and command files', async () => {
  const root = await fixture()
  await write(join(root, 'config.toml'), 'version = 1\nversion = 1\n')
  let result = await load(root)
  expect(result.ok).toBe(false)
  if (!result.ok) expect(result.errors[0]).toMatchObject({ filename: join(root, 'config.toml'), code: 'syntax' })
  await rm(join(root, 'config.toml'))
  await write(join(root, 'projects/local/commands.toml'), 'version = 1\nid = "invalid!"\ncommands = {}\n')
  result = await load(root)
  expect(result.ok).toBe(false)
  if (!result.ok) expect(result.errors[0]).toMatchObject({ code: 'schema', path: ['id'] })
})

test('rejects oversized definitions before parsing and ignores matching directories', async () => {
  const root = await fixture()
  await write(join(root, 'projects/local/commands.toml'), ' '.repeat(MAX_FILE_BYTES + 1))
  await mkdir(join(root, 'projects/local/directory.commands.toml'))
  const result = await load(root)
  expect(result.ok).toBe(false)
  if (!result.ok) expect(result.errors.map(e => e.code)).toEqual(['limit'])
})

test('normalizes file and command directories independently of supporting scripts', async () => {
  const root = await fixture()
  const directory = join(root, 'projects/site')
  const source = join(root, 'source')
  await write(join(directory, 'commands.toml'), command('default'))
  await write(join(directory, 'home.commands.toml'), command('home') + 'cwd = "~/source"\n')
  await write(join(directory, 'absolute.commands.toml'), command('absolute') + `cwd = "${source}"\n`)
  await write(join(directory, 'relative.commands.toml'), `version = 1
id = "relative"
cwd = "../../source"

[commands.web]
cwd = "./web"
run = { script = "scripts/serve.sh", interpreter = "../bin/sh" }

[commands.api]
cwd = "./api"
run.executable = "./bin/start"

[commands.sibling]
cwd = "../tools"
run.executable = "build"

[commands.absolute]
cwd = "${join(root, 'external')}"
run.executable = "./bin/start"

[commands.home]
cwd = "~/checkout"
run = { script = "scripts/check.sh", interpreter = "./bin/sh" }
`)
  const result = await load(root, root)
  if (!result.ok) throw new Error(JSON.stringify(result.errors))
  const [absolute, defaults, home, relative] = result.value.projects[0].files
  expect(defaults.paths).toEqual({ cwd: directory, commands: { test: { cwd: directory, executable: '/bin/sh' } } })
  expect(absolute.paths.cwd).toBe(source)
  expect(home.paths.commands.test.cwd).toBe(source)
  expect(relative.paths).toEqual({
    cwd: source,
    commands: {
      web: { cwd: join(source, 'web'), script: join(directory, 'scripts/serve.sh'), executable: join(source, 'bin/sh') },
      api: { cwd: join(source, 'api'), executable: join(source, 'api/bin/start') },
      sibling: { cwd: join(root, 'tools'), executable: 'build' },
      absolute: { cwd: join(root, 'external'), executable: join(root, 'external/bin/start') },
      home: { cwd: join(root, 'checkout'), script: join(directory, 'scripts/check.sh'), executable: join(root, 'checkout/bin/sh') },
    },
  })
})
