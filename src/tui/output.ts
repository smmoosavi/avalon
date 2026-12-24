import { Terminal, type IBufferCell, type IBufferLine } from '@xterm/headless'
import type { Client } from './client'
// Only emit SGR attributes derived from parsed cells, never raw process escape sequences.
function lineText(line: IBufferLine | undefined, cursor: number, reusable: IBufferCell) {
  if (!line) return ''
  let text = ''
  let previous = ''
  for (let x = 0; x < line.length; x++) {
    const cell = line.getCell(x, reusable)
    if (!cell?.getWidth()) continue
    if (cell.isAttributeDefault() && x !== cursor) {
      if (previous) text += '\x1b[0m'
      previous = ''
      text += cell.getChars() || ' '
      continue
    }
    const style: number[] = []
    if (cell.isBold()) style.push(1)
    if (cell.isUnderline()) style.push(4)
    if (cell.isInverse() || x === cursor) style.push(7)
    if (cell.isFgPalette()) style.push(38, 5, cell.getFgColor())
    if (cell.isBgPalette()) style.push(48, 5, cell.getBgColor())
    for (const [prefix, color] of [[38, cell.isFgRGB() ? cell.getFgColor() : -1], [48, cell.isBgRGB() ? cell.getBgColor() : -1]]) {
      if (color >= 0) style.push(prefix, 2, color >> 16, (color >> 8) & 255, color & 255)
    }
    const next = style.join(';')
    if (previous !== next) text += '\x1b[0m' + (next ? '\x1b[' + next + 'm' : '')
    previous = next
    text += cell.getChars() || ' '
  }
  return text.trimEnd() + (previous ? '\x1b[0m' : '')
}


// Only visible panels subscribe. Revisiting a run replays its retained output.
export function follow(api: Client, id: string, cols: number, rows: number, redraw: () => void) {
  const term = new Terminal({ cols, rows, allowProposedApi: true, scrollback: 5000 })
  const cell = term.buffer.active.getNullCell()
  let disposed = false
  let dirty = true
  let cursor = false
  let screen: string[] = []
  let size = ''
  const subscription = api.commands.output.subscribe({ id }, {
    onData({ data }) {
      if (!disposed && data.type === 'output') term.write(Buffer.from(data.data, 'base64'), () => {
        if (disposed) return
        dirty = true
        redraw()
      })
    },
    onError() { if (!disposed) { screen = ['Output disconnected']; dirty = false; redraw() } },
  })
  return {
    id,
    get offset() { return term.buffer.active.baseY - term.buffer.active.viewportY },
    page(direction: number) {
      if (direction) term.scrollLines(-direction * term.rows)
      else term.scrollToBottom()
      dirty = true
    },
    resize(width: number, height: number, active: boolean) {
      if (width !== term.cols || height !== term.rows) {
        term.resize(width, height)
        dirty = true
      }
      const next = active ? width + 'x' + height : ''
      if (next && next !== size) void api.commands.resize.mutate({ id, cols: width, rows: height }).catch(() => {})
      size = next
    },
    render(input: boolean) {
      if (dirty || input !== cursor) {
        cursor = input
        dirty = false
        const buffer = term.buffer.active
        const offset = buffer.baseY - buffer.viewportY
        screen = Array.from({ length: term.rows }, (_, y) =>
          lineText(buffer.getLine(buffer.viewportY + y), input && y === buffer.cursorY + offset ? buffer.cursorX : -1, cell))
      }
      return screen
    },
    dispose() {
      disposed = true
      subscription.unsubscribe()
      term.dispose()
    },
  }
}
export type Output = ReturnType<typeof follow>
