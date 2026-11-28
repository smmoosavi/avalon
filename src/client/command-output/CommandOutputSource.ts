import { TerminalOutputBuffer } from '../../shared/live-terminal/TerminalOutputBuffer'
import type { CommandEvent } from '../../server/commands/output-store'
import type { TerminalOutputSnapshot, TerminalOutputSource } from '../../shared/live-terminal/TerminalOutputSource'

/** Only the callback form used by this integration; real tRPC also offers iterators. */
type OutputSubscription = {
  subscribe(input: { id: string; afterSequence: number }, options: {
    onData(event: { id: string; data: CommandEvent }): void
    onError(error: { message: string }): void
    onComplete(): void
  }): { unsubscribe(): void }
}

/** One retained command history and one shared, lazily attached subscription. */
export class CommandOutputSource implements TerminalOutputSource {
  private snapshot: TerminalOutputSnapshot = { items: [], state: 'active' }
  private listeners = new Set<() => void>()
  private sequence = 0
  private buffer = new TerminalOutputBuffer()
  private decoder = new TextDecoder()
  private connection?: { unsubscribe?: () => void }

  private readonly output: OutputSubscription
  private readonly commandId: string
  constructor(output: OutputSubscription, commandId: string) {
    this.output = output
    this.commandId = commandId
  }

  getSnapshot = () => this.snapshot
  subscribe = (listener: () => void) => {
    // Each registration owns its detach, even if the callback is reused.
    const notify = () => listener()
    this.listeners.add(notify)
    if (this.listeners.size === 1 && this.snapshot.state !== 'completed') this.attach()
    return () => {
      this.listeners.delete(notify)
      if (!this.listeners.size) this.detach()
    }
  }

  private publish(snapshot: TerminalOutputSnapshot) {
    this.snapshot = snapshot
    this.listeners.forEach(listener => listener())
  }

  private detach() {
    const connection = this.connection
    this.connection = undefined
    connection?.unsubscribe?.()
  }

  private attach() {
    const connection: { unsubscribe?: () => void } = {}
    this.connection = connection
    if (this.snapshot.state === 'failed') this.publish({ items: this.snapshot.items, state: 'active' })
    const fail = (message: string) => {
      if (this.connection !== connection) return
      this.detach()
      this.publish({ items: this.snapshot.items, state: 'failed', message })
    }
    try {
      const subscription = this.output.subscribe({ id: this.commandId, afterSequence: this.sequence }, {
        onData: ({ data: event }) => {
          if (this.connection !== connection || event.sequence <= this.sequence) return
          try {
            if (event.type === 'output') {
              const bytes = Uint8Array.from(atob(event.data), character => character.charCodeAt(0))
              const text = this.decoder.decode(bytes, { stream: true })
              this.sequence = event.sequence
              this.publish({ items: this.buffer.append(text), state: 'active' })
            } else {
              const items = this.buffer.append(this.decoder.decode())
              this.sequence = event.sequence
              this.detach()
              this.publish({ items, state: 'completed', message: event.signal !== null ?
                `Command ended with signal ${event.signal}.` : `Command exited with code ${event.exitCode}.` })
            }
          } catch (error) {
            fail(error instanceof Error ? error.message : 'Could not decode command output.')
          }
        },
        onError: error => fail(error.message),
        onComplete: () => fail('Output stream ended before command completion.'),
      })
      connection.unsubscribe = () => subscription.unsubscribe()
      // Replay/termination may happen synchronously inside an injected subscribe.
      if (this.connection !== connection) subscription.unsubscribe()
    } catch (error) {
      fail(error instanceof Error ? error.message : 'Could not subscribe to command output.')
    }
  }
}
