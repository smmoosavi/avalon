import { expect, test } from 'bun:test'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { ActiveConfiguration } from './active'

test('reload publishes a complete frozen tree, excludes overlapping reloads and preserves the prior version on errors', async () => {
  const directory = await mkdtemp('/tmp/active-configuration-')
  const root = directory + '/projects/site'
  const active = new ActiveConfiguration({ directory, explicit: true })
  try {
    await mkdir(root, { recursive: true })
    const toml = 'version = 1\nid = "tasks"\ncommands.test.run.executable = "true-tool"'
    await writeFile(root + '/commands.toml', toml)
    expect(await active.reload()).toMatchObject({ ok: true })
    const original = active.current
    expect(Object.isFrozen(original)).toBe(true)
    expect(Object.isFrozen(original.projects[0].files[0].document.commands.test.run)).toBe(true)
    expect(Object.isFrozen(original.projects[0].files[0].paths.commands.test)).toBe(true)
    await writeFile(root + '/duplicate.commands.toml', toml)
    const loading = active.reload()
    await expect(active.reload()).rejects.toThrow('already in progress')
    expect(await loading).toMatchObject({ ok: false, errors: [{ code: 'duplicate' }] })
    expect(active.current).toBe(original)
    await rm(root + '/duplicate.commands.toml')
    await writeFile(root + '/commands.toml', toml + '\nid = "duplicate"')
    expect(await active.reload()).toMatchObject({ ok: false, errors: [{ code: 'syntax' }] })
    expect(active.current).toBe(original)
    await writeFile(root + '/commands.toml', toml)
    await active.reload()
    expect(active.current.revision).not.toBe(original.revision)
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})
