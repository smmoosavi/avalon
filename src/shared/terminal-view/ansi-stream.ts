import Anser from 'anser'
import { createStyle, type TerminalTextRun } from './ansi-style'

export type AnsiOutput =
  | { type: 'text'; run: TerminalTextRun }
  | { type: 'cursor-up'; count: number }
  | { type: 'erase-line'; mode: 0 | 1 | 2 }

/** A parser per output history; only new text and an unfinished escape are read. */
export class AnsiStream {
  private parser = new Anser()
  private pending = ''
  private style: TerminalTextRun['style'] = { fontWeight: 'normal' }

  append(text: string): AnsiOutput[] {
    const input = this.pending + text
    this.pending = ''
    const output: AnsiOutput[] = []
    const emit = (text: string) => {
      if (text) output.push({ type: 'text', run: { text, style: this.style } })
    }
    let position = 0
    while (position < input.length) {
      const start = input.indexOf('\u001b', position)
      if (start < 0) { emit(input.slice(position)); break }
      emit(input.slice(position, start))
      const tail = input.slice(start + 1)
      const match = /^\[([0-?]*)([ -/]*)([@-~])/.exec(tail)
      if (!match) {
        if (tail === '' || /^\[[0-?]*[ -/]*$/.test(tail)) {
          this.pending = input.slice(start)
          break
        }
        emit('\u001b')
        position = start + 1
        continue
      }
      const [, parameters, intermediates, command] = match
      if (!intermediates && command === 'm' && /^[\d;]*$/.test(parameters!)) {
        const entry = this.parser.processChunk(`${parameters}m`, { json: true }, true)
        this.style = createStyle(entry)
      } else if (!intermediates && /^\d*$/.test(parameters!)) {
        const value = Number(parameters)
        if (command === 'A') output.push({ type: 'cursor-up', count: Math.max(1, value) })
        else if (command === 'K' && (value === 0 || value === 1 || value === 2)) {
          output.push({ type: 'erase-line', mode: value })
        }
      }
      // Other complete CSI commands remain ignored; this is not a terminal emulator.
      position = start + 1 + match[0].length
    }
    return output
  }
}
