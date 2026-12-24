import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

export async function smokeTui(artifact: string, cwd: string) {
  const project = join(cwd, 'tui/projects/demo')
  await mkdir(project, { recursive: true })
  await writeFile(join(project, 'commands.toml'), `version = 1
id = "demo"
commands.hello.run.shell = "if test -f ran; then echo CCCCCCCCCCCC; else touch ran; echo AAAAAAAAAAAA; fi"
commands.second.run.shell = "echo BBBBBBBBBBBB; read line; echo DDDDDDDDDDDD"
commands.prompt.inputs.name = { label = "Username" }
commands.prompt.inputs.code = { label = "Passcode", secret = true }
commands.prompt.env.NAME = { input = "name" }
commands.prompt.env.CODE = { input = "code" }
commands.prompt.run.shell = 'test "$NAME" = demo && test "$CODE" = 00742 && echo EEEEEEEEEEEE'
layout.root = { id = "output", type = "viewer", kind = "command", options.commandId = "hello" }
`)
  const args = ['--config-dir', './tui', '--port', '0']
  const env = { ...process.env, TERM: 'xterm-256color', TMPDIR: cwd }
  try {
    await interact(artifact, cwd, args, env, [
      // Distinct repeated cells force a full repaint of each marker in differential terminal output.
      { wait: ['Layout', 'History', 'Ready'], keys: 'cr' },
      { wait: ['AAAAAAAAAAAA', 'Exit 0'], keys: '\x1b[A\x1b[Br' },
      { wait: ['BBBBBBBBBBBB'], keys: '\x1b[Ar' },
      // The previous run of hello must skip the intervening run of second.
      { wait: ['CCCCCCCCCCCC', '#2 Exit 0'], keys: 'h\x1b[B' },
      { wait: ['AAAAAAAAAAAA'], keys: 'a' },
      { wait: ['BBBBBBBBBBBB'], keys: 'q' },
    ])
    const url = Bun.spawnSync([artifact, 'url', ...args], { cwd, env })
    if (!url.success || !url.stdout.toString().includes('#token=')) throw new Error('Missing server after detach')
    await interact(artifact, cwd, args, env, [
      { wait: ['CCCCCCCCCCCC'], keys: 'a' },
      { wait: ['BBBBBBBBBBBB'], keys: 'R' },
      { wait: ['Configuration reloaded'], keys: 'i' },
      { wait: ['INPUT'], keys: 'done\r' },
      { wait: ['DDDDDDDDDDDD', '0 live'], keys: 'c\x1b[Br' },
      { wait: ['Username'], keys: 'demo\r00742' },
      { wait: ['Passcode', '•••••'], keys: '\r' },
      { wait: ['EEEEEEEEEEEE'], keys: 'q' },
    ])
  } finally {
    const stop = Bun.spawnSync([artifact, 'stop', ...args], { cwd, env })
    if (!stop.success) console.error(stop.stderr.toString())
  }
  if (Bun.spawnSync([artifact, 'url', ...args], { cwd, env }).success) throw new Error('Server still running')
}

async function interact(artifact: string, cwd: string, args: string[], env: NodeJS.ProcessEnv,
  steps: { wait: string[]; keys: string }[]) {
  let output = ''
  const child = Bun.spawn([artifact, 'tui', ...args], {
    cwd, env,
    terminal: {
      cols: 90, rows: 20,
      data(terminal, bytes) {
        output += Buffer.from(bytes).toString()
        const step = steps[0]
        if (step && step.wait.every(word => output.includes(word))) {
          steps.shift()
          output = ''
          terminal.write(step.keys)
        }
      },
    },
  })
  const timer = setTimeout(() => child.kill('SIGKILL'), 20000)
  try {
    if (await child.exited !== 0 || steps.length) throw new Error(`TUI smoke failed at ${steps[0]?.wait}: ${output.slice(-800)}`)
    const restored = output.split('\x1b[?1049l')[1]
    if (restored === undefined || restored.includes('AVALON')) throw new Error('Detach did not restore the shell screen')
  } finally {
    clearTimeout(timer)
    child.terminal?.close()
  }
}
