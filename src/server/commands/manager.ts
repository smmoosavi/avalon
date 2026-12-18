import { spawn, type Subprocess, type Terminal } from 'bun'
import { Buffer } from 'node:buffer'
import type { DefinitionIdentity } from '../../shared/command-configuration'
import { prepareLaunch } from './launch'
import { setTimeout, clearTimeout } from 'node:timers'
import { TRPCError } from '@trpc/server'
import { defer } from '../../shared/defer'
import { signalProcessSession, killProcessSession, hasLiveProcessSession } from './process-session'
import { MemoryOutputStore, type CommandEvent, type CommandEventPayload, type OutputStore } from './output-store'

export type StartCommand = {
  executable: string
  sudo?: boolean
  root?: boolean
  args?: string[]
  env?: Record<string, string>
  redact?: { args?: number[]; env?: string[] }
  cwd?: string
  label?: string
  cols?: number
  rows?: number
}

export type CommandInfo = {
  definition?: DefinitionIdentity
  revision?: string
  id: string
  executable: string
  sudo?: boolean
  root?: boolean
  args: string[]
  env?: Record<string, string>
  cwd: string
  label: string
  cols: number
  rows: number
  status: 'running' | 'stopping' | 'exited' | 'failed'
  startedAt: string
  endedAt: string | null
  exitCode: number | null
  signal: string | number | null
  lastSequence: number
  error: string | null
}

type Session = {
  info: CommandInfo
  process?: Subprocess
  terminal: Terminal
  sequence: number
  pending: Promise<void>
  done: Promise<void>
  version: number
  listeners: Set<() => void>
  killTimer?: ReturnType<typeof setTimeout>
  cleanup?: Promise<void>
  storageError?: Error
  finished: boolean
  retired: boolean
}

export class CommandManager {
  private sessions = new Map<string, Session>()
  private closed = false
  private store: OutputStore

  constructor(store: OutputStore = new MemoryOutputStore()) {
    this.store = store
  }

  start(input: StartCommand, source?: { definition: DefinitionIdentity; revision: string; script?: string }): { id: string } {
    if (this.closed) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'Command manager is closed.' })
    const launch = prepareLaunch(input, source?.script)
    const eof = defer()
    const session: Session = {
      info: {
        definition: source && { ...source.definition },
        revision: source?.revision,
        id: crypto.randomUUID(), ...launch.metadata, label: input.label ?? input.executable,
        cols: input.cols ?? 80, rows: input.rows ?? 24, status: 'running',
        startedAt: new Date().toISOString(), endedAt: null, exitCode: null, signal: null,
        lastSequence: 0, error: null,
      },
      terminal: undefined!, sequence: 0, pending: Promise.resolve(), done: Promise.resolve(),
      version: 0, listeners: new Set(), finished: false, retired: false,
    }
    try {
      session.process = spawn(launch.argv, {
        env: launch.environment,
        cwd: launch.cwd,
        terminal: {
          cols: session.info.cols, rows: session.info.rows,
          data: (_terminal, bytes) => this.enqueue(session, {
            type: 'output', encoding: 'base64', data: Buffer.from(bytes).toString('base64'),
          }),
          exit: () => eof.resolve(),
        },
      })
      session.terminal = session.process.terminal!
    } catch {
      launch.cleanup?.()
      throw new TRPCError({ code: 'BAD_REQUEST', message: launch.spawnError ?? 'Could not launch command. Check the executable and working directory.' })
    }
    this.sessions.set(session.info.id, session)
    session.done = this.finish(session, eof.promise, launch.killOnFailure, launch.cleanup)
    return { id: session.info.id }
  }

  list(): CommandInfo[] {
    return [...this.sessions.values()].map(({ info }) => ({
      ...info, args: [...info.args], env: { ...info.env }, definition: info.definition && { ...info.definition },
    }))
  }

  write(id: string, data: string): void {
    const session = this.running(id)
    session.terminal.write(data)
  }

  resize(id: string, cols: number, rows: number): void {
    const session = this.running(id)
    session.terminal.resize(cols, rows)
    session.info.cols = cols
    session.info.rows = rows
  }

  stop(id: string): void {
    const session = this.get(id)
    if (session.retired || session.killTimer || session.info.status === 'stopping') return
    if (!session.finished) session.info.status = 'stopping'
    this.signal(session, 'SIGTERM')
    session.killTimer = setTimeout(() => {
      void this.kill(session)
      session.killTimer = undefined
    }, 2000)
  }

  async *output(id: string, afterSequence = 0, signal?: AbortSignal): AsyncIterable<CommandEvent> {
    const session = this.get(id)
    if (afterSequence > session.sequence) {
      throw new TRPCError({ code: 'BAD_REQUEST', message: 'Output cursor is ahead of this command.' })
    }
    let cursor = afterSequence
    let wake: (() => void) | undefined
    const notify = () => { wake?.(); wake = undefined }
    session.listeners.add(notify)
    signal?.addEventListener('abort', notify)
    try {
      while (!signal?.aborted) {
        const version = session.version
        for await (const event of this.store.read(id, cursor)) {
          if (signal?.aborted) return
          if (event.sequence <= cursor) continue
          cursor = event.sequence
          yield event
        }
        if (session.info.error && cursor >= session.info.lastSequence) {
          throw new TRPCError({ code: 'PRECONDITION_FAILED', message: session.info.error })
        }
        if (session.finished && cursor >= session.info.lastSequence) return
        if (signal?.aborted) return
        if (version === session.version) await new Promise<void>((resolve) => { wake = resolve })
      }
    } finally {
      session.listeners.delete(notify)
      signal?.removeEventListener('abort', notify)
    }
  }

  async close(): Promise<void> {
    this.closed = true
    for (const session of this.sessions.values()) {
      clearTimeout(session.killTimer)
    }
    await Promise.all([...this.sessions.values()].map(async (session) => {
      await this.kill(session)
      await session.done
    }))
  }

  private get(id: string): Session {
    const session = this.sessions.get(id)
    if (!session) throw new TRPCError({ code: 'NOT_FOUND', message: 'Command not found.' })
    return session
  }

  private running(id: string): Session {
    const session = this.get(id)
    if (session.info.status !== 'running' || session.process?.exitCode !== null || session.terminal.closed) {
      throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'Command is no longer accepting input.' })
    }
    return session
  }

  private signal(session: Session, signal: NodeJS.Signals): void {
    if (!session.retired && session.process) signalProcessSession(session.process.pid, signal)
  }

  private kill(session: Session): Promise<void> {
    if (session.retired) return session.cleanup ?? Promise.resolve()
    if (!session.cleanup) {
      session.cleanup = killProcessSession(session.process!.pid)
      void session.cleanup.catch((cause: unknown) => {
        session.info.error = `Command cleanup failed: ${cause instanceof Error ? cause.message : String(cause)}`
        session.info.status = 'failed'
        this.notify(session)
      })
    }
    return session.cleanup
  }

  private notify(session: Session): void {
    session.version++
    for (const notify of session.listeners) notify()
  }

  private enqueue(session: Session, payload: CommandEventPayload): void {
    const event = { ...payload, sequence: ++session.sequence, timestamp: new Date().toISOString() } as CommandEvent
    session.pending = session.pending.then(async () => {
      if (session.storageError) return
      await this.store.append(session.info.id, event)
      session.info.lastSequence = event.sequence
      this.notify(session)
    }).catch((cause: unknown) => {
      if (session.storageError) return
      session.storageError = cause instanceof Error ? cause : new Error(String(cause))
      session.info.error = 'Output retention failed; the command was terminated to avoid silently losing output.'
      session.info.status = 'failed'
      void this.kill(session)
      this.notify(session)
    })
  }

  private async finish(session: Session, eof: Promise<void>, killOnFailure = false, cleanup?: () => void): Promise<void> {
    const code = await session.process!.exited.finally(cleanup)
    if (killOnFailure && code !== 0) await this.kill(session).catch(() => {})
    await eof
    // Retain history, but stop tracking an OS session once it is observed empty.
    try {
      session.retired = !hasLiveProcessSession(session.process!.pid)
    } catch {
      // Inspection is optional here: keep ownership, but always record the process exit.
    }
    if (session.retired) {
      clearTimeout(session.killTimer)
      session.killTimer = undefined
    }
    this.enqueue(session, { type: 'exit', exitCode: code, signal: session.process!.signalCode ?? null })
    await session.pending
    session.terminal.close()
    session.info.exitCode = code
    session.info.signal = session.process!.signalCode ?? null
    session.info.endedAt = new Date().toISOString()
    session.info.status = session.info.error ? 'failed' : 'exited'
    session.finished = true
    this.notify(session)
  }
}
