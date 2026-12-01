import { useWire, useWireValue } from '@forminator/react-wire'
import { Box, Button, Stack, TextField, ThemeProvider, createTheme } from '@mui/material'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { expect, userEvent, within } from 'storybook/test'
import { JsonViewer, formatJson, type JsonHoverTarget, type JsonValue } from './index'

const nested: JsonValue = { name: '世界 😀', count: 2.5, active: true, missing: null, items: ['same', 'same', { child: [false, {}] }] }
const meta = { title: 'Data/JsonViewer', component: JsonViewer, args: { value: nested } } satisfies Meta<typeof JsonViewer>
export default meta
type Story = StoryObj<typeof meta>

export const Nested: Story = {
  play: async ({ canvas }) => {
    const viewer = canvas.getByLabelText('JSON viewer')
    await expect(viewer.querySelector('code')!.textContent).toBe(JSON.stringify(nested, null, 2))
    await expect(viewer.querySelectorAll('[data-line]')).toHaveLength(16)
    for (const syntax of ['key', 'string', 'number', 'boolean', 'null', 'punctuation']) {
      await expect(viewer.querySelector(`[data-syntax="${syntax}"]`)).not.toBeNull()
    }
    await expect(viewer).toHaveStyle({ overflow: 'auto', maxHeight: '512px' })
  },
}
const narrowValue = {
  name: 'Narrow container',
  description: 'A long JSON string demonstrates how the viewer displays content inside a narrow container.',
  token: '0123456789'.repeat(20),
  nested: { items: ['世界 😀', { enabled: true, count: 42, missing: null }] },
}
export const NarrowContainer: Story = {
  args: {
    value: narrowValue,
    highlightedLines: [3],
  },
  render: args => <Stack data-testid="narrow-container" sx={{ width: 280, maxWidth: '100%' }}>
    <JsonViewer {...args} />
  </Stack>,
  play: async ({ canvas, args }) => {
    const container = canvas.getByTestId('narrow-container')
    const viewer = canvas.getByLabelText('JSON viewer')
    await expect(container.getBoundingClientRect().width).toBeLessThanOrEqual(280)
    await expect(viewer.getBoundingClientRect().width).toBeLessThanOrEqual(container.getBoundingClientRect().width)
    await expect(viewer.scrollWidth).toBeGreaterThan(viewer.clientWidth)
    await expect(viewer.querySelector('code')!.textContent).toBe(JSON.stringify(args.value, null, 2))
  },
}
export const NarrowContainerWrapped: Story = {
  ...NarrowContainer,
  args: { ...NarrowContainer.args, wrapLines: true },
  play: async ({ canvas, args }) => {
    const viewer = canvas.getByLabelText('JSON viewer')
    const container = canvas.getByTestId('narrow-container')
    await expect(viewer.getBoundingClientRect().width).toBeLessThanOrEqual(container.getBoundingClientRect().width)
    await expect(viewer.scrollWidth).toBe(viewer.clientWidth)
    const lineHeight = parseFloat(getComputedStyle(viewer).lineHeight)
    await expect(viewer.querySelector('[data-line="3"]')!.getBoundingClientRect().height).toBeGreaterThan(lineHeight * 2)
    await expect(viewer.querySelector('[data-line="4"]')!.getBoundingClientRect().height).toBeGreaterThan(lineHeight * 2)
    await expect(viewer.querySelectorAll('[data-line]')).toHaveLength(JSON.stringify(args.value, null, 2).split('\n').length)
    await expect(viewer.querySelector('[data-line="3"]')).toHaveAttribute('data-highlighted', 'true')
    await expect(viewer.querySelector('code')!.textContent).toBe(JSON.stringify(args.value, null, 2))
  },
}
// Test-only stories run in Chromium without automating the browsable examples.
const testOnlyTags = ['!dev', '!autodocs']
export const NestedSelectionTest: Story = {
  tags: testOnlyTags,
  play: async ({ canvas, args }) => {
    const viewer = canvas.getByLabelText('JSON viewer')
    const selection = window.getSelection()!
    selection.selectAllChildren(viewer.querySelector('code')!)
    await expect(selection.toString()).toBe(JSON.stringify(args.value, null, 2))
    selection.removeAllRanges()
  },
}
export const WrappedSelectionTest: Story = {
  ...NarrowContainerWrapped,
  tags: testOnlyTags,
  play: NestedSelectionTest.play,
}
const escaped = { 'quote"\nkey': 'line one\nline two\t"\\\u0000', markup: '<script>alert(1)</script><img src=x onerror="alert(1)">', unicode: 'é 世界 😀 \ud800' }
export const Escaping: Story = {
  args: { value: escaped },
  play: async ({ canvas }) => {
    const viewer = canvas.getByLabelText('JSON viewer')
    await expect(viewer.querySelector('code')!.textContent).toBe(JSON.stringify(escaped, null, 2))
    await expect(viewer.querySelector('script,img')).toBeNull()
    await expect(viewer.querySelectorAll('[data-line]')).toHaveLength(5)
  },
}
export const BidirectionalText: Story = {
  args: { value: { 'مرحبا': 'العالم', 'نام': 'سلام دنیا', mixed: 'English فارسی 123' } },
  render: args => <Stack dir="rtl"><JsonViewer {...args} /></Stack>,
  play: async ({ canvas, args }) => {
    const viewer = canvas.getByLabelText('JSON viewer')
    const line = viewer.querySelector('[data-line="2"]')!
    const key = line.querySelector('[data-syntax="key"]')!
    const colon = line.querySelector('[data-syntax="punctuation"]')!
    const value = line.querySelector('[data-syntax="string"]')!
    await expect(viewer).toHaveStyle({ direction: 'ltr' })
    await expect(key.getBoundingClientRect().right).toBeLessThanOrEqual(colon.getBoundingClientRect().left)
    await expect(colon.getBoundingClientRect().right).toBeLessThanOrEqual(value.getBoundingClientRect().left)
    await expect(viewer.querySelector('code')!.textContent).toBe(JSON.stringify(args.value, null, 2))
  },
}
const shapes: JsonValue[] = [null, true, false, 0, -42.5, '', 'hello\nworld', {}, [], [[], {}]]
export const PrimitiveAndEmptyShapes: Story = {
  render: () => <Stack spacing={1}>{shapes.map((value, i) => <JsonViewer key={i} value={value} aria-label={`Shape ${i}`} />)}</Stack>,
  play: async ({ canvas }) => {
    for (const [i, value] of shapes.entries()) {
      await expect(canvas.getByLabelText(`Shape ${i}`).querySelector('code')!.textContent).toBe(JSON.stringify(value, null, 2))
    }
    const cycle: Record<string, JsonValue> = {}; cycle.self = cycle
    for (const invalid of [undefined, NaN, Infinity, 1n, { a: undefined }, new Date(), cycle, Array(1)]) {
      await expect(() => formatJson(invalid as JsonValue)).toThrow(TypeError)
    }
  },
}
export const LightAndDark: Story = {
  render: () => <Stack spacing={2}>{(['light', 'dark'] as const).map(mode => <ThemeProvider key={mode} theme={createTheme({ palette: { mode } })}>
    <JsonViewer value={nested} aria-label={mode} highlightedLines={[2, 4]} />
  </ThemeProvider>)}</Stack>,
  play: async ({ canvas }) => {
    const light = canvas.getByLabelText('light')
    const dark = canvas.getByLabelText('dark')
    await expect(light.querySelector('[data-syntax="key"]')).toHaveStyle({ color: 'rgb(13, 71, 161)' })
    await expect(dark.querySelector('[data-syntax="key"]')).toHaveStyle({ color: 'rgb(144, 202, 249)' })
    await expect(light.querySelector('[data-line="2"]')).toHaveAttribute('data-highlighted', 'true')
    await expect(dark.querySelector('[data-line="4"]')).toHaveAttribute('data-highlighted', 'true')
  },
}

// Story controls translate range syntax into the viewer's existing array API.
function parseHighlightInput(text: string): number[] | null {
  if (!text.trim()) return []
  const lines = new Set<number>()
  const lineCount = formatJson(nested).length
  for (const part of text.split(',')) {
    const match = /^(\d+)(?:\s*-\s*(\d+))?$/.exec(part.trim())
    if (!match) return null
    const start = Number(match[1])
    const end = Number(match[2] ?? match[1])
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 1 || end < start) return null
    // Ignore nonexistent lines without expanding arbitrarily large ranges.
    for (let line = start; line <= Math.min(end, lineCount); line++) lines.add(line)
  }
  return [...lines].sort((a, b) => a - b)
}

function HighlightExample() {
  const highlight$ = useWire<readonly number[]>(null, [2])
  const [input, setInput] = useState('2')
  const [override, setOverride] = useState<readonly number[] | undefined>(undefined)
  const current = useWireValue(highlight$)
  const invalid = parseHighlightInput(input) === null
  return <Stack spacing={1}>
    <TextField label="Highlighted lines" value={input} error={invalid}
      helperText={invalid ? 'Use positive line numbers or ascending ranges, e.g. 3-5,8.' : 'Lines or ranges, e.g. 3-5,8. Blank clears highlighting.'}
      onChange={event => {
        const text = event.target.value
        setInput(text)
        const lines = parseHighlightInput(text)
        if (lines !== null) highlight$.setValue(lines)
      }} />
    <Button onClick={() => setOverride([4])}>Use prop</Button>
    <Button onClick={() => setOverride([])}>Empty prop</Button>
    <Button onClick={() => setOverride(undefined)}>Remove prop</Button>
    <output aria-label="Highlight wire">{JSON.stringify(current)}</output>
    <JsonViewer value={nested} highlight$={highlight$} highlightedLines={override} />
  </Stack>
}
export const ReactiveHighlighting: Story = {
  tags: ['!test'],
  render: () => <HighlightExample />,
}
export const ReactiveHighlightingTest: Story = {
  ...ReactiveHighlighting,
  tags: testOnlyTags,
  play: async ({ canvas }) => {
    const viewer = canvas.getByLabelText('JSON viewer')
    const active = () => [...viewer.querySelectorAll('[data-highlighted]')].map(line => Number(line.getAttribute('data-line')))
    const input = canvas.getByRole('textbox', { name: 'Highlighted lines' })
    await expect(active()).toEqual([2])
    await userEvent.clear(input)
    await userEvent.type(input, '3-5,8')
    await expect(active()).toEqual([3, 4, 5, 8])
    await expect(canvas.getByLabelText('Highlight wire')).toHaveTextContent('[3,4,5,8]')
    await userEvent.click(canvas.getByRole('button', { name: 'Use prop' }))
    await expect(active()).toEqual([4])
    await userEvent.clear(input)
    await userEvent.type(input, '3')
    await expect(active()).toEqual([4])
    await expect(canvas.getByLabelText('Highlight wire')).toHaveTextContent('[3]')
    await userEvent.click(canvas.getByRole('button', { name: 'Empty prop' }))
    await expect(active()).toEqual([])
    await expect(canvas.getByLabelText('Highlight wire')).toHaveTextContent('[3]')
    await userEvent.click(canvas.getByRole('button', { name: 'Remove prop' }))
    await expect(active()).toEqual([3])
    await userEvent.type(input, '-1')
    await expect(input).toHaveAttribute('aria-invalid', 'true')
    await expect(active()).toEqual([3])
    await userEvent.clear(input)
    await expect(active()).toEqual([])
    await userEvent.type(input, '3-5, 5,8')
    await expect(active()).toEqual([3, 4, 5, 8])
  },
}

const hoverData: JsonValue = { title: 'same', items: ['same', 'same', { child: [true] }], empty: {} }
function HoverExample({ initialValue = hoverData, wrapLines = false, viewerWidth }: { initialValue?: JsonValue; wrapLines?: boolean; viewerWidth?: number } = {}) {
  const hover$ = useWire<JsonHoverTarget | null>(null, null)
  const current = useWireValue(hover$)
  const [data, setData] = useState(initialValue)
  return <Stack spacing={1}>
    <Button onClick={() => setData({ replacement: 42 })}>Replace data</Button>
    <Box component="output" aria-label="Hover wire" sx={{ height: '4.5em', overflow: 'auto', overflowWrap: 'anywhere' }}>
      {JSON.stringify(current)}
    </Box>
    <Box sx={{ width: viewerWidth, maxWidth: '100%' }}>
      <JsonViewer value={data} hover$={hover$} wrapLines={wrapLines} />
    </Box>
  </Stack>
}
export const HoverPathsAndCleanup: Story = {
  tags: ['!test'],
  render: () => <HoverExample />,
}
export const HoverPathsAndCleanupTest: Story = {
  ...HoverPathsAndCleanup,
  tags: testOnlyTags,
  play: async ({ canvas }) => {
    const viewer = canvas.getByLabelText('JSON viewer')
    const state = () => JSON.parse(canvas.getByLabelText('Hover wire').textContent!)
    const hover = async (text: string, index = 0) => userEvent.hover(within(viewer).getAllByText(text, { exact: true })[index]!)
    await hover('"title"')
    await expect(state()).toEqual({ path: ['title'], kind: 'key', value: 'same', exact: true, startLine: 2, endLine: 2 })
    await hover('"same"')
    await expect(state()).toMatchObject({ path: ['title'], kind: 'value', value: 'same' })
    await hover('"same"', 1)
    await expect(state()).toMatchObject({ path: ['items', 0], kind: 'array-item', value: 'same' })
    await hover('"same"', 2)
    await expect(state()).toMatchObject({ path: ['items', 1], kind: 'array-item', value: 'same' })
    await hover('[')
    await expect(state()).toMatchObject({ path: ['items'], kind: 'value', value: hoverData.items, startLine: 3, endLine: 11 })
    await hover('{', 1)
    await expect(state()).toMatchObject({ path: ['items', 2], kind: 'array-item', value: { child: [true] } })
    await hover('true')
    await expect(state()).toMatchObject({ path: ['items', 2, 'child', 0], kind: 'array-item', value: true })
    await expect(state()).toMatchObject({ exact: true })
    const moveBeside = async (token: Element, offset: number) => {
      const rect = token.getBoundingClientRect()
      await userEvent.pointer({ target: token.closest('[data-line]')!, coords: {
        clientX: offset < 0 ? rect.left + offset : rect.right + offset,
        clientY: rect.top + rect.height / 2,
      } })
    }
    const trueToken = within(viewer).getByText('true', { exact: true })
    await moveBeside(trueToken, 20)
    await expect(state()).toMatchObject({ path: ['items', 2, 'child', 0], kind: 'array-item', value: true, exact: false })
    await moveBeside(trueToken, 30)
    await expect(state()).toMatchObject({ path: ['items', 2, 'child', 0], exact: false })
    const trueRow = trueToken.closest('[data-line]')!
    const rowBounds = trueRow.getBoundingClientRect()
    for (const clientY of [rowBounds.top + 1, rowBounds.bottom - 1]) {
      await userEvent.pointer({ target: trueRow, coords: { clientX: trueToken.getBoundingClientRect().right + 20, clientY } })
      await expect(state()).toMatchObject({ path: ['items', 2, 'child', 0], exact: false })
    }
    await hover('true')
    await expect(state()).toMatchObject({ path: ['items', 2, 'child', 0], exact: true })
    const childKey = within(viewer).getByText('"child"', { exact: true })
    await moveBeside(childKey, -10)
    await expect(state()).toMatchObject({ path: ['items', 2, 'child'], kind: 'key', value: [true], exact: false })
    await userEvent.hover(childKey)
    await expect(state()).toMatchObject({ path: ['items', 2, 'child'], kind: 'key', exact: true })
    const bracket = within(childKey.closest('[data-line]') as HTMLElement).getByText('[', { exact: true })
    await moveBeside(bracket, 20)
    await expect(state()).toMatchObject({ path: ['items', 2, 'child'], kind: 'value', value: [true], startLine: 7, endLine: 9, exact: false })
    await userEvent.hover(bracket)
    await expect(state()).toMatchObject({ path: ['items', 2, 'child'], kind: 'value', exact: true })
    await hover('}', 0)
    await expect(state()).toMatchObject({ path: ['items', 2], kind: 'array-item' })
    await hover(':')
    await expect(state()).toBeNull()
    await hover('"title"')
    await userEvent.hover(viewer.querySelector('[data-line="1"]')!)
    await expect(state()).toBeNull()
    await hover('"title"')
    await userEvent.unhover(viewer)
    await expect(state()).toBeNull()
    await hover('"title"')
    // Keyboard activation replaces data without moving the pointer off its target first.
    canvas.getByRole('button', { name: 'Replace data' }).focus()
    await userEvent.keyboard('{Enter}')
    await expect(state()).toBeNull()
    await expect(viewer.querySelector('code')!.textContent).toBe(JSON.stringify({ replacement: 42 }, null, 2))
  },
}

export const WrappedHover: Story = {
  tags: ['!test'],
  render: () => <HoverExample initialValue={narrowValue} wrapLines viewerWidth={280} />,
}
export const WrappedWhitespaceHoverTest: Story = {
  ...WrappedHover,
  tags: testOnlyTags,
  play: async ({ canvas }) => {
    const viewer = canvas.getByLabelText('JSON viewer')
    const token = viewer.querySelector('[data-line="4"] [data-syntax="string"]')!
    const fragments = [...token.getClientRects()]
    await expect(fragments.length).toBeGreaterThan(1)
    const last = fragments.at(-1)!
    await expect(last.right + 10).toBeLessThan(viewer.getBoundingClientRect().right)
    await userEvent.pointer({ target: token.closest('[data-line]')!, coords: {
      clientX: last.right + 10, clientY: last.top + last.height / 2,
    } })
    const state = () => JSON.parse(canvas.getByLabelText('Hover wire').textContent!)
    await expect(state()).toMatchObject({ path: ['token'], kind: 'value', value: narrowValue.token, exact: false, startLine: 4, endLine: 4 })
    const previous = fragments.at(-2)!
    const clientX = last.left + last.width / 2
    const clientY = (previous.bottom + last.top) / 2
    const gap = viewer.ownerDocument.elementFromPoint(clientX, clientY)!
    await expect(gap).not.toBe(token)
    await userEvent.pointer({ target: gap, coords: { clientX, clientY } })
    await expect(state()).toMatchObject({ path: ['token'], exact: false })
    await userEvent.pointer({ target: token, coords: {
      clientX: last.left + last.width / 2, clientY: last.top + last.height / 2,
    } })
    await expect(state()).toMatchObject({ path: ['token'], exact: true })
  },
}

export const WrappedSeparatorHoverTest: Story = {
  tags: testOnlyTags,
  render: () => <Stack sx={{ width: 170 }}><HoverExample wrapLines /></Stack>,
  play: async ({ canvas }) => {
    const viewer = canvas.getByLabelText('JSON viewer')
    const line = viewer.querySelector('[data-line="2"]')!
    const key = line.querySelector('[data-syntax="key"]')!
    const separator = line.querySelector('[data-syntax="space"]:not([data-json-indent])')!
    const value = line.querySelector('[data-syntax="string"]')!
    await expect(value.getBoundingClientRect().top).toBeGreaterThan(key.getBoundingClientRect().top)
    await expect(separator.getBoundingClientRect().top).toBeLessThan(value.getBoundingClientRect().top)
    await userEvent.hover(key)
    const state = () => JSON.parse(canvas.getByLabelText('Hover wire').textContent!)
    await expect(state()).toMatchObject({ path: ['title'], exact: true })
    const rowTop = line.getBoundingClientRect().top
    const rowHeight = parseFloat(getComputedStyle(line).lineHeight)
    for (const token of [line.querySelector('[data-syntax="punctuation"]')!, separator]) {
      const rect = token.getBoundingClientRect()
      const clientX = rect.left + rect.width / 2
      for (const clientY of [rect.top + rect.height / 2, rowTop + 1, rowTop + rowHeight - 1]) {
        await userEvent.hover(key)
        // Hit-test so vertical margins target the row, as they do with a real pointer.
        const target = viewer.ownerDocument.elementFromPoint(clientX, clientY)!
        await userEvent.pointer({ target, coords: { clientX, clientY } })
        await expect(state()).toBeNull()
      }
    }
    const indent = line.querySelector('[data-json-indent]')!
    const indentation = indent.getBoundingClientRect()
    await userEvent.pointer({ target: indent, coords: { clientX: indentation.left + indentation.width / 2, clientY: indentation.top + indentation.height / 2 } })
    await expect(state()).toMatchObject({ path: ['title'], kind: 'key', exact: false })
  },
}

function RootHoverExample() {
  const hover$ = useWire<JsonHoverTarget | null>(null, null)
  const current = useWireValue(hover$)
  return <Stack spacing={1}>
    <output aria-label="Root hover">{JSON.stringify(current)}</output>
    <JsonViewer value={42} hover$={hover$} aria-label="Primitive" />
    <JsonViewer value={shapes[8]!} hover$={hover$} aria-label="Empty array" />
    <JsonViewer value={shapes[7]!} hover$={hover$} aria-label="Empty object" />
  </Stack>
}
export const RootHover: Story = {
  tags: ['!test'],
  render: () => <RootHoverExample />,
}
export const RootHoverTest: Story = {
  ...RootHover,
  tags: testOnlyTags,
  play: async ({ canvas }) => {
    const state = () => JSON.parse(canvas.getByLabelText('Root hover').textContent!)
    for (const [label, value] of [['Primitive', 42], ['Empty array', []], ['Empty object', {}]] as const) {
      const viewer = canvas.getByLabelText(label)
      for (const token of viewer.querySelectorAll('[data-json-target]')) {
        await userEvent.hover(token)
        await expect(state()).toEqual({ path: [], kind: 'value', value, exact: true, startLine: 1, endLine: 1 })
      }
      await userEvent.unhover(viewer)
      await expect(state()).toBeNull()
    }
  },
}
const otherHover: JsonHoverTarget = { path: ['other'], kind: 'value', value: 'newer', exact: true, startLine: 1, endLine: 1 }
function SharedHoverExample() {
  const hover$ = useWire<JsonHoverTarget | null>(null, null)
  const current = useWireValue(hover$)
  const [shown, setShown] = useState(true)
  const [data, setData] = useState<JsonValue>(hoverData)
  return <Stack spacing={1}>
    <Button onClick={() => hover$.setValue(otherHover)}>Publish newer hover</Button>
    <Button onClick={() => setData({ replacement: true })}>Replace shared data</Button>
    <Button onClick={() => setShown(false)}>Unmount viewer</Button>
    <output aria-label="Shared hover">{JSON.stringify(current)}</output>
    {shown && <JsonViewer value={data} hover$={hover$} />}
  </Stack>
}
export const SharedWireOwnership: Story = {
  tags: ['!test'],
  render: () => <SharedHoverExample />,
}
export const SharedWireOwnershipTest: Story = {
  ...SharedWireOwnership,
  tags: testOnlyTags,
  play: async ({ canvas }) => {
    const state = () => JSON.parse(canvas.getByLabelText('Shared hover').textContent!)
    const activate = async (name: string) => {
      canvas.getByRole('button', { name }).focus()
      await userEvent.keyboard('{Enter}')
    }
    await userEvent.hover(canvas.getByText('"title"'))
    await activate('Publish newer hover')
    await activate('Replace shared data')
    await expect(state()).toEqual(otherHover)
    await userEvent.hover(canvas.getByText('true', { exact: true }))
    await expect(state()).toMatchObject({ path: ['replacement'], value: true })
    await activate('Publish newer hover')
    await activate('Unmount viewer')
    await expect(state()).toEqual(otherHover)
  },
}
