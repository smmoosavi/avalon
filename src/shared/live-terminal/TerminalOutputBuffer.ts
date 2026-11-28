import { AnsiStream } from '../terminal-view/ansi-stream'
import type { TerminalTextRun } from '../terminal-view/ansi-style'
import type { TerminalOutputItem } from './TerminalOutputSource'

/** Slice display text without splitting UTF-16 surrogate pairs; retain its styles. */
function sliceRuns(runs: readonly TerminalTextRun[], start: number, end = Infinity) {
  const result: TerminalTextRun[] = []
  let position = 0
  for (const run of runs) {
    const characters = Array.from(run.text)
    const from = Math.max(0, start - position)
    const to = Math.min(characters.length, end - position)
    if (from < to) result.push(from === 0 && to === characters.length ? run :
      { text: characters.slice(from, to).join(''), style: run.style })
    position += characters.length
    if (position >= end) break
  }
  return result
}
const length = (runs: readonly TerminalTextRun[]) => runs.reduce((sum, run) => sum + Array.from(run.text).length, 0)

/** Incremental display rows with a cursor for loggers that rewrite their footer. */
export class TerminalOutputBuffer {
  private parser = new AnsiStream()
  private items: readonly TerminalOutputItem[] = []
  private nextId = 0
  private row = 0
  private column = 0

  append(text: string): readonly TerminalOutputItem[] {
    const incoming = this.parser.append(text)
    if (!incoming.length) return this.items
    const items = [...this.items]
    let changed = false
    const replace = (runs: readonly TerminalTextRun[]) => {
      const previous = items[this.row]
      items[this.row] = { id: previous?.id ?? this.nextId++, runs }
      changed = true
    }
    const current = () => {
      const runs = items[this.row]?.runs ?? []
      const last = runs.at(-1)
      return last?.text === '\n' ? { body: runs.slice(0, -1), newline: [last] } : { body: runs, newline: [] }
    }
    for (const operation of incoming) {
      if (operation.type === 'cursor-up') {
        this.row = Math.max(0, this.row - operation.count)
      } else if (operation.type === 'erase-line') {
        const { body, newline } = current()
        const width = length(body)
        if (!width) continue
        if (operation.mode === 0) {
          if (this.column < width) replace([...sliceRuns(body, 0, this.column), ...newline])
        } else if (operation.mode === 1) {
          replace([
            { text: ' '.repeat(Math.min(this.column + 1, width)), style: {} },
            ...sliceRuns(body, this.column + 1), ...newline,
          ])
        } else replace(newline)
      } else {
        const { run } = operation
        for (const part of run.text.split(/(\r|\n)/)) {
          if (!part) continue
          if (part === '\r') { this.column = 0; continue }
          const { body, newline } = current()
          if (part === '\n') {
            if (!newline.length) replace([...body, { text: '\n', style: run.style }])
            this.row++
            this.column = 0
          } else {
            const width = length(body)
            const end = this.column + Array.from(part).length
            replace([
              ...sliceRuns(body, 0, this.column),
              ...(this.column > width ? [{ text: ' '.repeat(this.column - width), style: {} }] : []),
              { text: part, style: run.style }, ...sliceRuns(body, end), ...newline,
            ])
            this.column = end
          }
        }
      }
    }
    if (changed) this.items = items
    return this.items
  }
}
