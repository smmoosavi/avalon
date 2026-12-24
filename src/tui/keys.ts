import { decodePrintableKey, parseKey } from '@earendil-works/pi-tui'

const special = new Map([
  ['enter', '\r'], ['tab', '\t'], ['escape', '\x1b'], ['backspace', '\x7f'],
  ['up', '\x1b[A'], ['down', '\x1b[B'], ['left', '\x1b[D'], ['right', '\x1b[C'],
  ['pageUp', '\x1b[5~'], ['pageDown', '\x1b[6~'], ['home', '\x1b[H'], ['end', '\x1b[F'], ['delete', '\x1b[3~'],
])

function commandBytes(key: string) {
  if (key === 'shift+tab') return '\x1b[Z'
  const base = key.replace(/^(?:(?:shift|alt|ctrl)\+)+/, '')
  let value = special.get(base) ?? (base === 'space' ? ' ' : base)
  if (value.length !== 1) return special.get(key)
  if (key.includes('shift+')) value = value.toUpperCase()
  if (key.includes('ctrl+')) {
    if (base === 'backspace' || base === '?') value = '\x7f'
    else if (/^[a-z@-_ ]$/.test(value)) value = String.fromCharCode(value.charCodeAt(0) & 31)
    else return
  }
  return key.includes('alt+') ? '\x1b' + value : value
}

// Pi negotiates extended keyboard protocols with the outer terminal. The
// command PTY expects ordinary key bytes, including Ctrl+C for interrupts.
export function readKey(data: string) {
  if (data.startsWith('\x1b[200~') && data.endsWith('\x1b[201~')) {
    const bytes = data.slice(6, -6)
    return { key: undefined, text: bytes.replace(/\p{Cc}/gu, ''), bytes }
  }
  const key = parseKey(data)
  const printable = decodePrintableKey(data)
  const text = printable ?? (/\p{Cc}/u.test(data) ? '' : data)
  const bytes = printable ?? (key ? commandBytes(key) : undefined) ?? data
  return { key, text, bytes }
}
