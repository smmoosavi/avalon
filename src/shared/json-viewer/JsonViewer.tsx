import { useWireValue, type ReadonlyWire, type Wire } from '@forminator/react-wire'
import { Box } from '@mui/material'
import { useLayoutEffect, useMemo, useRef, type PointerEvent } from 'react'
import { formatJson, type JsonHoverTarget, type JsonValue } from './model'

export type JsonHoverWire = Wire<JsonHoverTarget | null>
export type JsonHighlightWire = ReadonlyWire<readonly number[]>
export interface JsonViewerProps {
  value: JsonValue
  hover$?: JsonHoverWire
  highlight$?: JsonHighlightWire
  /** 1-based lines. Defined props (including []) override the wire without writing it. */
  highlightedLines?: readonly number[]
  /** Soft-wrap long lines without changing JSON line numbers. Defaults to false. */
  wrapLines?: boolean
  'aria-label'?: string
}
const emptyLines: readonly number[] = []

export function JsonViewer({ value, hover$, highlight$, highlightedLines, wrapLines = false, 'aria-label': label = 'JSON viewer' }: JsonViewerProps) {
  const lines = useMemo(() => formatJson(value), [value])
  const approximateTargets = useRef(new WeakMap<JsonHoverTarget, JsonHoverTarget>())
  const wireLines = useWireValue(highlight$, emptyLines)
  const highlighted = new Set(highlightedLines ?? wireLines)
  const owned = useRef<JsonHoverTarget | null>(null)
  const clear = () => {
    if (owned.current && hover$?.getValue() === owned.current) hover$.setValue(null)
    owned.current = null
  }
  useLayoutEffect(() => {
    return () => {
      if (owned.current && hover$?.getValue() === owned.current) hover$.setValue(null)
      owned.current = null
    }
  }, [lines, hover$])
  const targets = new Map<string, JsonHoverTarget>()
  const onPointer = (event: PointerEvent<HTMLElement>) => {
    if (!hover$) return
    const element = event.target as HTMLElement
    const id = element.closest<HTMLElement>('[data-json-target]')?.dataset.jsonTarget
    let target = id === undefined ? undefined : targets.get(id)
    // Only indentation and row margins are eligible, never internal separators.
    if (!target && (!element.dataset.syntax || element.dataset.jsonIndent === 'true')) {
      const line = element.closest<HTMLElement>('[data-line]')
      const bounds = line?.getBoundingClientRect()
      const style = line && getComputedStyle(line)
      if (line && bounds && style && event.clientX >= bounds.left + parseFloat(style.paddingLeft)) {
        // Derive the actual row height to include leading and fractional-pixel rounding.
        const rowHeight = bounds.height / Math.max(1, Math.round(bounds.height / parseFloat(style.lineHeight)))
        const row = Math.floor((event.clientY - bounds.top) / rowHeight)
        const inRow = (rect: DOMRect) => Math.floor((rect.top + rect.height / 2 - bounds.top) / rowHeight) === row
        // The row receives events in the leading above/below excluded glyphs too.
        const excluded = [...line.querySelectorAll<HTMLElement>('[data-syntax="punctuation"]:not([data-json-target]), [data-syntax="space"]:not([data-json-indent])')]
          .some(token => [...token.getClientRects()].some(rect => inRow(rect) && event.clientX >= rect.left && event.clientX < rect.right))
        if (excluded) { clear(); return }
        // Project tokens across the full row height, including soft-wrap gaps.
        const fragments = [...line.querySelectorAll<HTMLElement>('[data-json-target]')].flatMap(token =>
          [...token.getClientRects()].filter(inRow)
            .map(rect => ({ rect, target: targets.get(token.dataset.jsonTarget!)! })))
        const first = fragments.reduce<(typeof fragments)[number] | undefined>((edge, item) => !edge || item.rect.left < edge.rect.left ? item : edge, undefined)
        const last = fragments.reduce<(typeof fragments)[number] | undefined>((edge, item) => !edge || item.rect.right > edge.rect.right ? item : edge, undefined)
        const nearby = fragments.find(item => event.clientX >= item.rect.left && event.clientX < item.rect.right)
          ?? (first && event.clientX < first.rect.left ? first : last && event.clientX >= last.rect.right ? last : undefined)
        if (nearby) {
          target = approximateTargets.current.get(nearby.target)
          if (!target) {
            target = { ...nearby.target, exact: false }
            approximateTargets.current.set(nearby.target, target)
          }
        }
      }
    }
    if (!target) { clear(); return }
    if (hover$.getValue() !== target) hover$.setValue(target)
    owned.current = target
  }
  return <Box component="pre" dir="ltr" aria-label={label} tabIndex={0} onPointerLeave={clear}
    onPointerOver={onPointer} onPointerMove={onPointer}
    sx={theme => ({
      m: 0, py: 1, minWidth: 0, maxWidth: '100%', maxHeight: '32rem', overflow: 'auto',
      bgcolor: 'background.paper', color: 'text.primary', border: 1, borderColor: 'divider', borderRadius: 1,
      fontFamily: 'monospace', fontSize: '0.875rem', lineHeight: 1.6, tabSize: 2,
      '& [data-syntax="key"], & [data-syntax="string"]': { unicodeBidi: 'isolate' },
      '& [data-syntax="key"]': { color: theme.palette.mode === 'dark' ? '#90caf9' : '#0d47a1' },
      '& [data-syntax="string"]': { color: theme.palette.mode === 'dark' ? '#a5d6a7' : '#256029' },
      '& [data-syntax="number"]': { color: theme.palette.mode === 'dark' ? '#ffcc80' : '#914600' },
      '& [data-syntax="boolean"]': { color: theme.palette.mode === 'dark' ? '#ce93d8' : '#762593' },
      '& [data-syntax="null"]': { color: theme.palette.mode === 'dark' ? '#ef9a9a' : '#a51f29' },
      '& [data-syntax="punctuation"]': { color: 'text.secondary' },
    })}>
    <code>{lines.map((tokens, index) => <Box component="span" key={index} data-line={index + 1}
      data-highlighted={highlighted.has(index + 1) ? 'true' : undefined}
      sx={theme => ({ display: 'block', position: 'relative', minWidth: wrapLines ? 0 : 'max-content', pr: 2,
        pl: `calc(${String(lines.length).length + 2}ch + ${theme.spacing(2)})`,
        whiteSpace: wrapLines ? 'pre-wrap' : 'pre', overflowWrap: wrapLines ? 'anywhere' : 'normal',
        bgcolor: highlighted.has(index + 1) ? 'action.selected' : undefined,
        '&::before': { content: 'attr(data-line)', position: 'absolute', top: 0, left: 0, width: `${String(lines.length).length + 2}ch`,
          textAlign: 'right', color: 'text.secondary', userSelect: 'none' } })}>
      {tokens.map((token, tokenIndex) => {
        const id = `${index}:${tokenIndex}`
        if (token.target) targets.set(id, token.target)
        return <span key={tokenIndex} data-syntax={token.syntax} data-json-indent={token.syntax === 'space' && tokenIndex === 0 ? 'true' : undefined}
          data-json-target={token.target ? id : undefined}>{token.text}</span>
      })}{index < lines.length - 1 ? '\n' : ''}
    </Box>)}</code>
  </Box>
}
