# Live terminal

<!-- Update when terminal APIs, wire ownership, or collection and viewing lifecycles change. -->

One wire connects the control, replaceable logic, collector, and viewers. The
control provides a stable wire; it contains no execution logic. React owners
normally create wires with `useWire`:

```tsx
import { useWire } from '@forminator/react-wire'
import {
  LiveTerminalControl, LiveTerminalLogic, LiveTerminalCollector, LiveTerminalViewer,
  type LiveTerminalSnapshot, type TerminalViewFns,
} from './live-terminal'

function CommandTerminal({ source, controller }) {
  const terminal$ = useWire<LiveTerminalSnapshot, TerminalViewFns>(null, () => source.getSnapshot())
  return <LiveTerminalControl wire$={terminal$}>
    <LiveTerminalLogic fns={controller} />
    <LiveTerminalCollector source={source} />
    <LiveTerminalViewer />
  </LiveTerminalControl>
}
```

`LiveTerminalControl` can also own its wire when `wire$` is omitted. It creates
that wire using `useWire` and provides it through one context. An explicit wire
always wins over context, including when a prop changes. `useLiveTerminalWire()`
resolves context for custom consumers; without a wire or ancestor it throws.

`LiveTerminalLogic` gets the wire from props or context and attaches the three
required handlers with `useFn`. Replace that component or its `fns` prop to replace
behavior while preserving the wire and output. Custom logic components can bind
`useFn` directly instead. Mount one execution handler per method; additional
listeners may observe dispatches. Controls and wire creation never bind handlers.
Mount action logic before offering actions to consumers. Calls without a mounted
handler follow react-wire's ordinary unhandled-event behavior; a supplied deferred
will remain pending. Passive viewers need no action logic.

```ts
import type { Defer } from '../defer'

interface TerminalViewFns {
  run: (completion?: Defer<void>) => void
  stop: (completion?: Defer<void>) => void
  write: (data: string, completion?: Defer<void>) => void
}
```

The wire is `Wire<LiveTerminalSnapshot, TerminalViewFns>`. Functions are separate
from rendered snapshots; output updates do not replace bindings. Dispatches return
`void`, since react-wire broadcasts to multiple listeners. Completion is optional:

```ts
import { defer } from '../defer'

terminal$.fns.run()
const completion = defer()
terminal$.fns.write('001027\n', completion)
await completion.promise
```

The execution logic settles the supplied deferred exactly once with
`completion?.resolve()` or `completion?.reject(error)`. Observer listeners must
not settle it. Without a deferred, execution logic owns error reporting. The
terminal forwards the deferred unchanged and does not wrap or swallow errors.

`run` refers to the associated definition. Owning execution logic collects fresh
configured launch inputs and OTP, cancels safely, resolves argv/env, and
launches. `stop` and `write` target its currently selected execution. The terminal
knows no configuration syntax, tRPC, command strings, or IDs. `write` forwards the exact string:
no implicit newline, numeric OTP conversion, logging, or persistence. Backend
handlers, input forms, prompt detection, keyboard input, resize, and restart are
outside this module.

## Passive viewing and collection

`LiveTerminalOutputWire` and `ReadonlyLiveTerminalOutputWire` are only narrower
type aliases for output consumers. An action wire is assignable to either; there
is no separate output context, hook, factory, or control. `ReadonlyLiveTerminalWire`
prevents snapshot writes but still exposes actions. Viewers accept the narrower
readonly type, and collectors accept the narrower writable type.

```tsx
<LiveTerminalControl>
  <LiveTerminalCollector source={source} />
  {visible && <LiveTerminalViewer />}
  <LiveTerminalViewer label="Second viewer" />
</LiveTerminalControl>
```

Preloaded output needs no collector or execution logic:

```tsx
const output$ = useWire<LiveTerminalSnapshot>(null, savedSnapshot)
return <LiveTerminalViewer wire$={output$} label="Saved output" />
```

For specific ownership outside React, use the package's `createWire` directly;
this module has no wire factories. Explicit wires allow collectors, logic, and
viewers to live in separate subtrees.

The collector subscribes to `TerminalOutputSource` on mount and publishes final
render-ready snapshots, including synchronous replay, completion and failure.
Sources own decoding, ANSI processing and retained history. The collector forwards
snapshots without cloning rows or reparsing history. Snapshots, rows and runs must
be immutable and keep identity until changed.

Changing source or wire detaches the old subscription and publishes the new source
snapshot. Late callbacks from detached subscriptions are ignored. Unmounting a
viewer only removes its wire subscription. Unmounting logic only removes its
handlers; it does not cancel already-dispatched work. Neither control, collector,
nor logic cleanup stops commands or clears snapshots. Mount one collector per wire
for authoritative output; multiple viewers can share it. Multiple snapshot writers
have last-write-wins semantics. Collection continues while viewers are hidden when
the collector and its control remain mounted.

`<LiveTerminal source={source} label="Command output" />` remains the passive
convenience composition of control, collector, and viewer, using `useWire`. It
requires no execution adapter. Unmounting it also unmounts its collector.

Pass `fillHeight` to `LiveTerminal`, `LiveTerminalViewer`, or `TerminalView` to fill
a parent with a defined height. Long output scrolls inside the terminal.
By default, the terminal grows with its contents.

Pass `autoScroll` to any of these components to scroll to the end on mount and
follow new output. Scrolling up pauses following. Scroll back to the bottom or
select **Scroll to end** to resume. Auto-scroll defaults to off.
