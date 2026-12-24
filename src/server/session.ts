import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { lstat, mkdir, unlink } from 'node:fs/promises'
import { createConnection, createServer } from 'node:net'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

export type Session = { url: string; token: string }

// Only the owning user can obtain the browser token or request shutdown.
export async function sessionPath(directory: string, port: number) {
  const uid = process.getuid!()
  const root = join(process.env.XDG_RUNTIME_DIR || tmpdir(), 'avalon-' + uid)
  await mkdir(root, { mode: 0o700, recursive: true })
  const info = await lstat(root)
  if (!info.isDirectory() || info.uid !== uid || (info.mode & 0o077)) {
    throw new Error('Expected a private runtime directory at ' + root)
  }
  const key = createHash('sha256').update(JSON.stringify([directory, port])).digest('hex').slice(0, 24)
  return join(root, key + '.sock')
}

export function contact(path: string, action: 'info' | 'stop' = 'info') {
  return new Promise<Session | undefined>((resolve, reject) => {
    const socket = createConnection(path, () => socket.write(action + '\n'))
    let data = ''
    socket.setTimeout(action === 'stop' ? 30000 : 3000, () => socket.destroy(new Error('Server did not respond')))
    socket.on('data', chunk => { data += chunk })
    socket.on('error', (error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT' || error.code === 'ECONNREFUSED') resolve(undefined)
      else reject(error)
    })
    socket.on('end', () => {
      try { resolve(JSON.parse(data)) } catch { reject(new Error('Invalid Avalon server response')) }
    })
  })
}

export async function publish(path: string, session: Session, shutdown: () => Promise<void>) {
  if (await contact(path)) throw new Error('Avalon is already running. Use avalon tui or avalon url.')
  await unlink(path).catch((error: NodeJS.ErrnoException) => { if (error.code !== 'ENOENT') throw error })
  const listener = createServer(socket => {
    socket.on('error', () => socket.destroy())
    socket.setTimeout(3000, () => socket.destroy())
    let request = ''
    socket.on('data', chunk => {
      request += chunk
      if (!request.includes('\n')) return
      socket.pause()
      socket.setTimeout(0)
      const reply = () => socket.end(JSON.stringify(session))
      if (request === 'stop\n') void shutdown().then(reply, () => socket.destroy())
      else if (request === 'info\n') reply()
      else socket.destroy()
    })
  })
  await new Promise<void>((resolve, reject) => {
    listener.once('error', reject)
    listener.listen(path, resolve)
  })
  return listener
}

export async function attach(path: string, port: number, configDir?: string) {
  const session = await contact(path)
  if (session) return session
  const args = [Bun.main, 'serve', '--port', String(port)]
  if (configDir) args.push('--config-dir', configDir)
  const child = spawn(process.execPath, args, { detached: true, stdio: 'ignore' })
  child.unref()
  let failure: Error | undefined
  child.on('error', error => { failure = error })
  for (let attempt = 0; attempt < 150; attempt++) {
    await Bun.sleep(100)
    const ready = await contact(path)
    if (ready) return ready
    if (failure) throw failure
    if (child.exitCode !== null || child.signalCode !== null) break
  }
  throw new Error('Could not start Avalon. Run avalon serve with the same options to see the startup error.')
}
