import { expect, test } from 'bun:test'
import { defer } from '../../shared/defer'
import { prepareAskpass } from './askpass'
import { prepareLaunch } from './launch'
import { CommandManager } from './manager'
import { MemoryOutputStore, type CommandEvent, type OutputStore } from './output-store'

const text = (events: CommandEvent[]) => Buffer.concat(events.flatMap((event) =>
  event.type === 'output' ? [Buffer.from(event.data, 'base64')] : [])).toString()
const collect = async (events: AsyncIterable<CommandEvent>) => {
  const result: CommandEvent[] = []
  for await (const event of events) result.push(event)
  return result
}
const script = (source: string) => ({ executable: 'bash', args: ['-c', source] })

async function withManager(run: (manager: CommandManager) => Promise<void>, store?: OutputStore) {
  const manager = new CommandManager(store)
  try { await run(manager) } finally { await manager.close() }
}

test('retains complete binary output and exit, with independent finished-command replay', () => withManager(async (manager) => {
  const { id } = manager.start(script("printf '\\377hello'; printf 'error' >&2; exit 7"))
  const events = await collect(manager.output(id))
  expect(events.at(-1)).toMatchObject({ type: 'exit', exitCode: 7 })
  const bytes = Buffer.concat(events.flatMap((event) => event.type === 'output' ? [Buffer.from(event.data, 'base64')] : []))
  expect(bytes).toEqual(Buffer.concat([Buffer.from([255]), Buffer.from('helloerror')]))
  expect(events.map((event) => event.sequence)).toEqual(events.map((_, index) => index + 1))
  expect(await collect(manager.output(id))).toEqual(events)
  expect(await collect(manager.output(id, events[0]!.sequence))).toEqual(events.slice(1))
  expect(manager.list()[0]).toMatchObject({ id, status: 'exited', exitCode: 7 })
}))

test('retains a large final burst before exit', () => withManager(async (manager) => {
  const { id } = manager.start({ executable: process.execPath, args: ['--eval', 'process.stdout.write("x".repeat(512 * 1024))'] })
  const events = await collect(manager.output(id))
  expect(text(events)).toBe('x'.repeat(512 * 1024))
  expect(events.at(-1)?.type).toBe('exit')
}))

test('write and resize affect the terminal; disconnecting a viewer leaves the process alive', () => withManager(async (manager) => {
  const { id } = manager.start(script("printf ready; read -r line; stty size; printf 'answer:%s' \"$line\""))
  const abort = new AbortController()
  const first = manager.output(id, 0, abort.signal)[Symbol.asyncIterator]()
  const initial = await first.next()
  expect(initial.value?.type).toBe('output')
  abort.abort()
  await first.return?.()
  expect(manager.list()[0]?.status).toBe('running')
  manager.resize(id, 101, 37)
  manager.write(id, 'hello\n')
  const replay = await collect(manager.output(id))
  expect(text(replay)).toContain('37 101')
  expect(text(replay)).toContain('answer:hello')
  expect(() => manager.write(id, 'again')).toThrow('no longer accepting input')
  expect(() => manager.resize(id, 80, 24)).toThrow('no longer accepting input')
}))

test('concurrent viewers receive identical replay and live output through a delayed store', async () => {
  const memory = new MemoryOutputStore()
  const store: OutputStore = {
    async append(id, event) { await Bun.sleep(2); await memory.append(id, event) },
    async *read(id, after) { await Bun.sleep(2); yield* memory.read(id, after) },
  }
  await withManager(async (manager) => {
    const { id } = manager.start(script('for i in 1 2 3 4 5; do printf "$i"; sleep 0.01; done'))
    const [first, second] = await Promise.all([collect(manager.output(id)), collect(manager.output(id))])
    expect(text(first)).toBe('12345')
    expect(second).toEqual(first)
    expect(await collect(manager.output(id))).toEqual(first)
  }, store)
})

test('stop terminates shell children, escalates an ignored TERM, and is idempotent', () => withManager(async (manager) => {
  const { id } = manager.start(script("trap '' TERM; printf ready; sleep 60"))
  const iterator = manager.output(id)[Symbol.asyncIterator]()
  await iterator.next()
  manager.stop(id)
  manager.stop(id)
  const remaining: CommandEvent[] = []
  for await (const event of { [Symbol.asyncIterator]: () => iterator }) remaining.push(event)
  expect(remaining.at(-1)?.type).toBe('exit')
  expect(manager.list()[0]?.status).toBe('exited')
  manager.stop(id)
}))

test('storage failure is surfaced and terminates the process instead of silently truncating output', async () => {
  const store: OutputStore = {
    async append() { throw new Error('Storage unavailable') },
    async *read() {},
  }
  await withManager(async (manager) => {
    const { id } = manager.start(script('printf ready; sleep 60'))
    await expect(collect(manager.output(id))).rejects.toThrow('Output retention failed')
    await manager.close()
    expect(manager.list()[0]).toMatchObject({ status: 'failed', error: expect.stringContaining('Output retention failed') })
  }, store)
})

test('unknown IDs, invalid cursors, spawn failures, and manager shutdown are handled', () => withManager(async (manager) => {
  expect(() => manager.start({ executable: '/no/such/executable' })).toThrow('Could not launch command')
  expect(manager.list()).toEqual([])
  expect(() => manager.write('missing', 'x')).toThrow('Command not found')
  await expect(collect(manager.output('missing'))).rejects.toThrow('Command not found')
  const { id } = manager.start(script('sleep 60'))
  await expect(collect(manager.output(id, 99))).rejects.toThrow('cursor is ahead')
  await manager.close()
  expect(() => manager.start(script('true'))).toThrow('closed')
}))

async function expectTerminated(pid: number) {
  const { readFileSync } = await import('node:fs')
  for (let attempt = 0; attempt < 100; attempt++) {
    try {
      const stat = readFileSync(`/proc/${pid}/stat`, 'utf8')
      if (stat.slice(stat.lastIndexOf(')') + 2).startsWith('Z')) return
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return
      throw error
    }
    await Bun.sleep(25)
  }
  throw new Error(`Process ${pid} survived command cleanup`)
}

async function childPid(events: AsyncIterable<CommandEvent>) {
  const iterator = events[Symbol.asyncIterator]()
  let output = ''
  while (true) {
    const next = await iterator.next()
    if (next.done) throw new Error('Command exited before reporting child PID')
    output += text([next.value])
    const match = output.match(/child:(\d+)\r?\n/)
    if (match) return { pid: Number(match[1]), iterator }
  }
}

test('stop escalation survives root exit and PTY EOF for a redirected TERM-resistant child', () => withManager(async (manager) => {
  const child = 'trap "" TERM HUP; printf "child:%s\\n" "$$"; exec sleep 60 </dev/null >/dev/null 2>&1'
  const { id } = manager.start(script(`bash -c '${child}' & wait`))
  const { pid, iterator } = await childPid(manager.output(id))
  manager.stop(id)
  await collect({ [Symbol.asyncIterator]: () => iterator })
  await Bun.sleep(2200)
  await expectTerminated(pid)
}))

test('close terminates interactive shell job groups and drains their PTY output', () => withManager(async (manager) => {
  const { id } = manager.start({ executable: 'bash', args: ['--noprofile', '--norc', '-ic',
    'trap "" HUP; sleep 60 & printf "child:%s\\n" "$!"; wait',
  ] })
  const { pid, iterator } = await childPid(manager.output(id))
  await manager.close()
  await collect({ [Symbol.asyncIterator]: () => iterator })
  await expectTerminated(pid)
}))

test('close rescans for a job group forked after the first process snapshot', async () => {
  const { mkdtemp, writeFile, readFile, rm } = await import('node:fs/promises')
  const { tmpdir } = await import('node:os')
  const { join } = await import('node:path')
  const directory = await mkdtemp(join(tmpdir(), 'command-cleanup-race-'))
  const originalPath = process.env.PATH
  try {
    await writeFile(join(directory, 'ps'), `#!/bin/bash
/bin/ps "$@" > '${directory}/snapshot'
if [ ! -e '${directory}/once' ]; then
  : > '${directory}/once'
  : > '${directory}/go'
  while [ ! -e '${directory}/ready' ]; do sleep 0.005; done
fi
cat '${directory}/snapshot'
`, { mode: 0o755 })
    await withManager(async (manager) => {
      const { id } = manager.start({ executable: 'bash', args: ['--noprofile', '--norc', '-ic',
        `trap '' HUP TERM; printf 'waiting\n'; while [ ! -e '${directory}/go' ]; do read -t 0.01 line || :; done; sleep 60 </dev/null >/dev/null 2>&1 & printf '%s' "$!" > '${directory}/pid'; : > '${directory}/ready'; wait`,
      ] })
      const events = manager.output(id)[Symbol.asyncIterator]()
      await events.next()
      try {
        process.env.PATH = `${directory}:${originalPath}`
        await manager.close()
      } finally {
        process.env.PATH = originalPath
      }
      await collect({ [Symbol.asyncIterator]: () => events })
      await expectTerminated(Number(await readFile(join(directory, 'pid'), 'utf8')))
    })
  } finally {
    process.env.PATH = originalPath
    await rm(directory, { recursive: true, force: true })
  }
})

test('a standalone manager host stays alive until stop escalation cleans its redirected child', async () => {
  const { readFileSync } = await import('node:fs')
  const { killProcessSession } = await import('./process-session')
  const managerPath = new URL('./manager.ts', import.meta.url).pathname
  const source = `
    import { CommandManager } from ${JSON.stringify(managerPath)};
    const manager = new CommandManager();
    const child = 'trap "" TERM HUP; printf "child:%s\\n" "$$"; exec sleep 60 </dev/null >/dev/null 2>&1';
    const { id } = manager.start({ executable: 'bash', args: ['-c', "bash -c '" + child + "' & wait"] });
    const output = manager.output(id)[Symbol.asyncIterator]();
    let text = '';
    while (true) {
      const next = await output.next();
      if (next.done) throw new Error('Missing child PID');
      if (next.value.type === 'output') text += Buffer.from(next.value.data, 'base64').toString();
      const match = text.match(/child:(\\d+)/);
      if (match) { console.log(match[1]); break; }
    }
    manager.stop(id);
    while (!(await output.next()).done) {}
  `
  const host = Bun.spawn([process.execPath, '--eval', source], { stdout: 'pipe', stderr: 'inherit' })
  const timeout = setTimeout(() => host.kill(), 7000)
  let pid = 0
  const cleanupChild = async () => {
    if (pid) {
      try {
        const stat = readFileSync(`/proc/${pid}/stat`, 'utf8')
        const fields = stat.slice(stat.lastIndexOf(')') + 2).split(' ')
        if (fields[0] !== 'Z') await killProcessSession(Number(fields[3]))
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
      }
    }
  }
  try {
    const output = await new Response(host.stdout).text()
    pid = Number(output.trim())
    expect(await host.exited).toBe(0)
    expect(pid).toBeGreaterThan(0)
    await expectTerminated(pid)
  } finally {
    clearTimeout(timeout)
    host.kill()
    await cleanupChild()
  }
}, 10_000)

test('finished empty process sessions are retired while their output remains readable', async () => {
  const { mkdtemp, writeFile, rm } = await import('node:fs/promises')
  const { tmpdir } = await import('node:os')
  const { join } = await import('node:path')
  const directory = await mkdtemp(join(tmpdir(), 'command-retired-session-'))
  const originalPath = process.env.PATH
  try {
    await writeFile(join(directory, 'ps'), '#!/bin/sh\nexit 99\n', { mode: 0o755 })
    await withManager(async (manager) => {
      const { id } = manager.start(script('printf retained'))
      const events = await collect(manager.output(id))
      try {
        // An inspection here could mistake a recycled session ID for an owned process.
        process.env.PATH = `${directory}:${originalPath}`
        manager.stop(id)
        await manager.close()
        expect(await collect(manager.output(id))).toEqual(events)
      } finally {
        process.env.PATH = originalPath
      }
    })
  } finally {
    process.env.PATH = originalPath
    await rm(directory, { recursive: true, force: true })
  }
})

test('exit recording completes when the optional process retirement probe fails', async () => {
  const { mkdtemp, writeFile, rm } = await import('node:fs/promises')
  const { tmpdir } = await import('node:os')
  const { join } = await import('node:path')
  const directory = await mkdtemp(join(tmpdir(), 'command-retirement-failure-'))
  const originalPath = process.env.PATH
  try {
    await writeFile(join(directory, 'ps'), '#!/bin/sh\nexit 99\n', { mode: 0o755 })
    await withManager(async (manager) => {
      try {
        process.env.PATH = `${directory}:${originalPath}`
        const { id } = manager.start({ executable: '/bin/true' })
        const events = await collect(manager.output(id, 0, AbortSignal.timeout(1000)))
        expect(events).toEqual([expect.objectContaining({ type: 'exit', exitCode: 0, sequence: 1 })])
        expect(manager.list()[0]).toMatchObject({ id, status: 'exited', exitCode: 0 })
        expect(await collect(manager.output(id))).toEqual(events)
      } finally {
        process.env.PATH = originalPath
      }
    })
  } finally {
    process.env.PATH = originalPath
    await rm(directory, { recursive: true, force: true })
  }
})

test('a paused live snapshot drains retained output before reporting a later append failure', async () => {
  const memory = new MemoryOutputStore()
  const snapshotCaptured = defer()
  const releaseSnapshot = defer()
  const firstAppend = defer()
  const exitRejected = defer()
  const retained: CommandEvent[] = []
  let paused = false
  const store: OutputStore = {
    async append(id, event) {
      if (event.type === 'exit') {
        exitRejected.resolve()
        throw new Error('Storage unavailable')
      }
      await memory.append(id, event)
      retained.push(event)
      firstAppend.resolve()
    },
    async *read(id, after) {
      const snapshot = await collect(memory.read(id, after))
      if (!paused) {
        paused = true
        snapshotCaptured.resolve()
        await releaseSnapshot.promise
      }
      yield* snapshot
    },
  }
  await withManager(async (manager) => {
    const { id } = manager.start(script('read -r one; read -r two'))
    const iterator = manager.output(id)[Symbol.asyncIterator]()
    const first = iterator.next()
    try {
      await snapshotCaptured.promise
      manager.write(id, 'one\n')
      await firstAppend.promise
      manager.write(id, 'two\n')
      await exitRejected.promise
      await manager.close()
      expect(retained).toHaveLength(2)
      releaseSnapshot.resolve()
      const received = [(await first).value, (await iterator.next()).value]
      expect(received).toEqual(retained)
      await expect(iterator.next()).rejects.toThrow('Output retention failed')
    } finally {
      releaseSnapshot.resolve()
    }
  }, store)
})

test('root wraps the resolved program in pkexec while keeping literal arguments and redacted metadata', () => {
  const literal = '001 $(false) " *'
  const launch = prepareLaunch({ executable: 'id', root: true, args: [literal], redact: { args: [0] } })
  expect(launch.argv).toEqual(['/usr/bin/pkexec', '--disable-internal-agent', '/usr/bin/id', literal])
  expect(launch.metadata).toMatchObject({ executable: 'id', root: true, args: ['[redacted]'] })
  expect(prepareLaunch({ executable: '/bin/sh', root: false }).argv).toEqual(['/bin/sh'])
  expect(() => prepareLaunch({ executable: 'id', root: true, sudo: true })).toThrow()
})

async function withFakeSudo(source: string, run: (manager: CommandManager, cwd: string) => Promise<void>) {
  const { mkdtemp, writeFile, rm } = await import('node:fs/promises')
  const root = await mkdtemp('/tmp/command-auth-')
  const { PATH, SUDO_ASKPASS } = process.env
  try {
    await writeFile(root + '/sudo', '#!/bin/sh\n' + source, { mode: 0o700 })
    process.env.PATH = root + ':' + PATH
    process.env.SUDO_ASKPASS = root + '/fake-helper'
    await withManager(manager => run(manager, root))
  } finally {
    process.env.PATH = PATH
    if (SUDO_ASKPASS === undefined) delete process.env.SUDO_ASKPASS
    else process.env.SUDO_ASKPASS = SUDO_ASKPASS
    await rm(root, { recursive: true, force: true })
  }
}

test('sudo false skips authentication', () => withFakeSudo('exit 1', async manager => {
  const { id } = manager.start({ ...script('printf ready'), sudo: false })
  expect(text(await collect(manager.output(id)))).toBe('ready')
}))

test('askpass uses backend env then execs literal target in the same PTY session', () => withFakeSudo(`
  echo "$*|$SUDO_ASKPASS|$CC_PRIVATE|$PPID|$(ps -o sid= -p $$ | tr -d ' ')|$(tty)"
`, async (manager, cwd) => {
  const literal = '001 $(false) " *'
  const { id } = manager.start({
    executable: '/bin/sh', sudo: true, cwd, env: { CC_PRIVATE: '002', PATH: '/bin' },
    args: ['-c', 'echo "$PWD|$PATH|$CC_PRIVATE|$1|$$|$(tty)"', 'test', literal],
    redact: { args: [3], env: ['CC_PRIVATE'] },
  })
  const events = await collect(manager.output(id))
  const [auth, target] = text(events).trim().split(/\r?\n/)
  const [, , , leader, sid, tty] = auth.split('|')
  expect(auth).toBe(`-A true|${cwd}/fake-helper||${leader}|${sid}|${tty}`)
  expect(leader).toBe(sid)
  expect(tty).toStartWith('/dev/')
  expect(target).toBe(`${cwd}|/bin|002|${literal}|${leader}|${tty}`)
  expect(manager.list()[0].env?.CC_PRIVATE).toBe('[redacted]')
  expect(manager.list()[0].args[3]).toBe('[redacted]')
}))

test.skipIf(process.platform !== 'linux')('sudo respects backend and system helpers and isolates the Zenity fallback', () =>
  withFakeSudo('echo "auth:$SUDO_ASKPASS"; echo "title:$COMMAND_CENTER_SUDO_TITLE"', async manager => {
    const installed = (path: string) => path === '/usr/bin/zenity'
    expect(prepareAskpass(() => '', installed)).toBeUndefined()
    delete process.env.SUDO_ASKPASS
    expect(prepareAskpass(() => '  Path askpass /custom/helper', installed)).toBeUndefined()
    expect(prepareAskpass(() => '', path => path !== '/usr/bin/zenity')).toBeUndefined()

    const { id } = manager.start({
      executable: '/bin/sh', args: ['-c', 'echo "target:$SUDO_ASKPASS$COMMAND_CENTER_SUDO_TITLE"'],
      label: 'Check sudo access',
      sudo: true, env: { PATH: '/missing' },
    })
    const events = await collect(manager.output(id))
    const [auth, title, target] = text(events).trim().split(/\r?\n/)
    if (auth !== 'auth:') {
      expect(title).toBe('title:Check sudo access')
      expect(auth).toMatch(/^auth:.*\/command-center-askpass-[^/]+\/askpass$/)
      expect(await Bun.file(auth.slice(5)).exists()).toBe(false)
    }
    expect(target).toBe('target:')
    expect(events.at(-1)).toMatchObject({ exitCode: 0 })
  }))

test.skipIf(process.platform !== 'linux')('Zenity displays the literal command title instead of the sudo prompt', () =>
  withFakeSudo('exit 1', async () => {
    delete process.env.SUDO_ASKPASS
    const helper = prepareAskpass(() => '#Path askpass /custom/helper', path => path === '/usr/bin/zenity')
    if (!helper?.cleanup) throw new Error('Expected a temporary Zenity helper')
    try {
      const source = await Bun.file(helper.path).text()
      expect(source).toContain('exec /usr/bin/zenity --password')
      const stub = source.replace('/usr/bin/zenity', '/bin/echo')
      const title = 'Deploy $(false) " *'
      const result = Bun.spawnSync(['/bin/sh', '-c', stub, 'askpass', '[sudo] password:'], {
        env: { COMMAND_CENTER_SUDO_TITLE: title },
      })
      expect(result.stdout.toString().trim()).toBe(`--password --title=Command Center — sudo: ${title}`)
    } finally {
      helper.cleanup()
    }
    expect(await Bun.file(helper.path).exists()).toBe(false)
  }))

test('failed or cancelled authentication never runs the target', () => withFakeSudo('exit 1', async manager => {
  const { id } = manager.start({ ...script('echo unexpected'), sudo: true })
  const events = await collect(manager.output(id))
  expect(text(events)).toContain('askpass helper')
  expect(text(events)).not.toContain('unexpected')
  expect(events.at(-1)).toMatchObject({ exitCode: 1 })
}))

for (const action of ['stop', 'shutdown']) {
  test(action + ' terminates pending authentication even if the helper handles TERM as success', () =>
    withFakeSudo("trap 'exit 0' TERM; echo $$; sleep 60", async (manager, cwd) => {
      const { id } = manager.start({ ...script('touch unexpected'), cwd, sudo: true })
      const iterator = manager.output(id)[Symbol.asyncIterator]()
      const pid = Number(text([(await iterator.next()).value]))
      await iterator.return?.()
      expect(pid).toBeGreaterThan(1)
      if (action === 'stop') manager.stop(id)
      else await manager.close()
      await collect(manager.output(id))
      await expectTerminated(pid)
      expect(await Bun.file(cwd + '/unexpected').exists()).toBe(false)
    }))
}
