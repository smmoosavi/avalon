import { TerminalOutputBuffer } from './TerminalOutputBuffer'
import type { TerminalOutputSnapshot, TerminalOutputSource } from './index'

/** Controllable, transport-free source for examples and browser tests. */
export class StoryOutputSource implements TerminalOutputSource {
  private buffer = new TerminalOutputBuffer()
  private snapshot: TerminalOutputSnapshot
  readonly listeners = new Set<() => void>()
  constructor(text = '') { this.snapshot = { items: this.buffer.append(text), state: 'active' } }
  getSnapshot = () => this.snapshot
  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }
  update(snapshot: TerminalOutputSnapshot) {
    this.snapshot = snapshot
    this.listeners.forEach(listener => listener())
  }
  append(text: string) { this.update({ ...this.snapshot, items: this.buffer.append(text) }) }
}
