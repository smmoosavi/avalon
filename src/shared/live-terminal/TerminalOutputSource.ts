import type { TerminalTextRun } from '../terminal-view/ansi-style'

/** A display row, including its newline when present. IDs are source-local. */
export interface TerminalOutputItem {
  readonly id: number
  readonly runs: readonly TerminalTextRun[]
}

/** Unchanged rows retain object identity. Cursor edits replace only affected rows. */
export type TerminalOutputSnapshot = Readonly<{
  items: readonly TerminalOutputItem[]
  state: 'active' | 'completed' | 'failed'
  message?: string
}>

/**
 * Snapshots retain identity until changed. Items and runs are immutable.
 * Subscribe attaches a consumer (such as a collector) and returns its detach
 * function; detaching never terminates the producer. Notify if the snapshot changes during attachment.
 */
export interface TerminalOutputSource {
  getSnapshot(): TerminalOutputSnapshot
  subscribe(listener: () => void): () => void
}
