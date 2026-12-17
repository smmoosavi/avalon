import { randomBytes } from 'node:crypto'
import { parseArgs } from 'node:util'

const serverArgs = process.argv.slice(2)
parseArgs({ args: serverArgs, options: { 'config-dir': { type: 'string' } } })

const token = randomBytes(32).toString('hex')

const children = [
  Bun.spawn([process.execPath, 'src/server/index.ts', ...serverArgs], {
    stdin: 'inherit', stdout: 'inherit', stderr: 'inherit',
    env: { ...process.env, COMMAND_CENTER_DEV_TOKEN: token },
  }),
  Bun.spawn(['node', 'node_modules/vite/bin/vite.js'], {
    stdin: 'inherit', stdout: 'inherit', stderr: 'inherit',
  }),
]

let stop!: () => void
const stopped = new Promise<void>((resolve) => { stop = resolve })
process.on('SIGINT', stop)
process.on('SIGTERM', stop)

try {
  const exitCode = await Promise.race([
    ...children.map((child) => child.exited.then((code) => code || 1)),
    stopped.then(() => 0),
  ])
  process.exitCode = exitCode
} finally {
  for (const child of children) child.kill()
  await Promise.all(children.map((child) => child.exited))
}
