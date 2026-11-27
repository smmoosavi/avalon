type EventBase = { sequence: number; timestamp: string }

export type CommandEventPayload =
  | { type: 'output'; data: string; encoding: 'base64' }
  | { type: 'exit'; exitCode: number; signal: string | number | null }

export type CommandEvent = EventBase & CommandEventPayload

/** Append in increasing sequence order; resolve once readable. Read is a finite snapshot after the cursor. */
export interface OutputStore {
  append(commandId: string, event: CommandEvent): Promise<void>
  read(commandId: string, afterSequence?: number): AsyncIterable<CommandEvent>
}

/** No truncation: output is retained until this store is discarded. */
export class MemoryOutputStore implements OutputStore {
  private events = new Map<string, CommandEvent[]>()

  async append(commandId: string, event: CommandEvent): Promise<void> {
    let events = this.events.get(commandId)
    if (!events) this.events.set(commandId, events = [])
    events.push({ ...event })
  }

  async *read(commandId: string, afterSequence = 0): AsyncIterable<CommandEvent> {
    const events = this.events.get(commandId) ?? []
    const length = events.length
    let start = 0
    let end = length
    while (start < end) {
      const middle = Math.floor((start + end) / 2)
      if (events[middle]!.sequence <= afterSequence) start = middle + 1
      else end = middle
    }
    for (let index = start; index < length; index++) {
      yield { ...events[index]! }
    }
  }
}
