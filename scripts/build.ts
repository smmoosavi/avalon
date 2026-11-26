import { chmod, mkdtemp, readdir, rm } from 'node:fs/promises'
import { join } from 'node:path'
import type { EmbeddedAssets } from '../src/server/assets'

const root = join(import.meta.dir, '..')
const vite = Bun.spawn([process.execPath, '--bun', 'node_modules/vite/bin/vite.js', 'build'], {
  cwd: root, stdout: 'inherit', stderr: 'inherit',
})
if (await vite.exited !== 0) throw new Error('Frontend build failed')

const assets: EmbeddedAssets = {}
const dist = join(root, 'dist')
for (const path of await readdir(dist, { recursive: true, withFileTypes: true })) {
  if (!path.isFile()) continue
  const filePath = join(path.parentPath, path.name)
  const file = Bun.file(filePath)
  assets[`/${filePath.slice(dist.length + 1)}`] = {
    content: Buffer.from(await file.arrayBuffer()).toString('base64'),
    type: file.type || 'application/octet-stream',
  }
}

const temporary = await mkdtemp(join(root, '.command-center-build-'))
try {
  const entrypoint = join(temporary, 'entry.ts')
  await Bun.write(entrypoint, `import { startServer } from '../src/server/http';\nstartServer({ assets: ${JSON.stringify(assets)} });\n`)
  const result = await Bun.build({
    entrypoints: [entrypoint], target: 'bun', minify: true,
  })
  if (!result.success) throw new AggregateError(result.logs, 'Backend build failed')
  const artifact = join(root, 'command-center')
  await Bun.write(artifact, `#!/usr/bin/env bun\n${await result.outputs[0]!.text()}`)
  await chmod(artifact, 0o755)
  console.log(`Built ${artifact} (requires Bun)`)
} finally {
  await rm(temporary, { recursive: true, force: true })
}
