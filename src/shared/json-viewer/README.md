# JsonViewer

<!-- Update when the viewer API, rendering, or wire behavior changes. Keep application-specific preview formats out of this guide. -->

A read-only MUI JSON viewer with two-space indentation, selectable text, syntax colors,
1-based line numbers, and bounded horizontal/vertical scrolling. The gutter uses CSS
content so numbers are absent from the JSON text and ordinary copied selections.

```tsx
import { useWire, useWireValue } from '@forminator/react-wire'
import { JsonViewer, type JsonHoverTarget } from './shared/json-viewer'

const data = { name: 'Ada', enabled: true }

function Example() {
  const hover$ = useWire<JsonHoverTarget | null>(null, null)
  const highlight$ = useWire<readonly number[]>(null, [2, 3])
  const hovered = useWireValue(hover$)
  return <>
    <JsonViewer value={data}
      hover$={hover$} highlight$={highlight$} wrapLines />
    <output>{JSON.stringify(hovered?.path)}</output>
  </>
}
```

`value: JsonValue` is required. Optional `hover$` is a writable
`Wire<JsonHoverTarget | null>`; optional `highlight$` is a
`ReadonlyWire<readonly number[]>` (writable wires work too). Keep wire identities
stable as required by react-wire. `highlightedLines?: readonly number[]` overrides
the wire whenever defined, including `[]`. Setting it back to `undefined` restores
the current wire value. The viewer never writes highlight state. Unknown line numbers
have no effect. `aria-label` defaults to “JSON viewer”; the scroll area is focusable.

`wrapLines?: boolean` defaults to `false` (horizontal scrolling). Set it to `true`
to soft-wrap long lines, including unbroken strings, within the available width.
Continuation rows stay beside the gutter. Line numbers, highlight numbers, and hover
ranges still refer to the original JSON lines; copied JSON gains no extra newlines.

Hover targets contain `path` (string object keys and numeric array indices), `kind`,
`value`, `exact`, and inclusive `startLine`/`endLine`. Keys report `kind: 'key'` and their
associated property value, with the key's single-line range. Object property values
report `'value'`; direct array items report `'array-item'`, including nested containers.
Root primitives and root containers report `'value'` at path `[]`. Both opening and
closing container delimiters identify that container with its full line range. An empty
container's two delimiters identify the same target. Direct token hover reports
`exact: true`. Leading indentation and trailing whitespace on a displayed row report
the first or last token's target with `exact: false`; for example, left of a property
key selects its key, while right of its opening bracket selects the container value.
Soft-wrapped rows use their own visible edge tokens. Vertical gaps between wrapped
text rows also retain the token under the pointer's horizontal position with `exact: false`.
Commas, colons, internal spacing,
and the line-number gutter have no target and clear this viewer's hover. Leaving, replacing data, or
unmounting clears only a value still owned by this viewer, preserving another writer's
newer hover on a shared wire. Repeated entry into the same target avoids wire writes.

Treat data as immutable: retain its root reference while unchanged (hoist static data
or memoize derived data), and pass a new root reference when changing it. Object key order
follows JavaScript enumeration order, matching `JSON.stringify(value, null, 2)` for
supported data. Strings use native JSON escaping and render as React text, including
markup-looking strings, newlines, control characters, Unicode, and lone surrogates.
`formatJson` and the JSON/path/hover/token types are also exported for reuse.

Unsupported input throws `TypeError`: undefined, functions, symbols, bigint,
nonfinite numbers, cycles, sparse arrays, accessors, and nonplain objects such as Dates.
Only own enumerable string object keys and array indices participate; extra array
properties and symbol/nonenumerable object keys are ignored. Shared acyclic objects
are supported. This is a fully expanded viewer for reasonably sized documents; it
does not virtualize or collapse nodes.
