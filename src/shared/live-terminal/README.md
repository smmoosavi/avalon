# Live terminal

`LiveTerminalViewer` renders an immutable `LiveTerminalSnapshot` from a
`@forminator/react-wire` wire. It has no output source or transport subscription.
A preloaded snapshot needs no collector:

```tsx
import { createLiveTerminalWire, LiveTerminalViewer } from './live-terminal'

const output$ = createLiveTerminalWire({
  items: [{ id: 0, runs: [{ text: 'Ready\n', style: {} }] }],
  state: 'completed',
})
<LiveTerminalViewer wire$={output$} label="Saved output" />
// output$.setValue(nextSnapshot) updates the viewer.
```

Keep collection mounted independently of a conditional viewer:

```tsx
import { LiveTerminalControl, LiveTerminalCollector, LiveTerminalViewer } from './live-terminal'

<LiveTerminalControl>
  <LiveTerminalCollector source={source} />
  {visible && <LiveTerminalViewer />}
  <LiveTerminalViewer label="Second viewer" />
</LiveTerminalControl>
```

`LiveTerminalControl` owns a stable wire across rerenders. Supply `wire$` to share
an externally owned wire instead. Collector and viewer each accept `wire$`;
an explicit wire always wins over context. They can be mounted in separate
subtrees with the same explicit wire. `useLiveTerminalWire()` resolves context
for custom consumers; without an explicit wire or control ancestor it throws a
clear error. Viewers also accept `ReadonlyLiveTerminalWire`.

The collector subscribes to `TerminalOutputSource` on mount and publishes its
final render-ready snapshots, including synchronous replay, completion and
failure. Existing sources own decoding, ANSI processing and retained history;
the collector forwards snapshots without cloning rows or reparsing history.
Snapshots, rows and runs must be immutable and keep identity until changed.

Changing source or wire detaches the old collector subscription and publishes
the new source snapshot. Late callbacks from a detached subscription are ignored.
Unmounting a viewer only removes its wire subscription. Unmounting the collector
never stops a command or clears the wire; the last snapshot remains readable.
Mount one collector per wire for a single authoritative output; multiple viewers
can share it. Multiple writers use the wire's usual last-write-wins semantics.
A control alone does not collect output. Collection continues while viewers are
hidden only when the collector and its control remain mounted.

For the existing simple usage, `LiveTerminal` owns and composes all three pieces:

```tsx
import { LiveTerminal } from './live-terminal'

<LiveTerminal source={source} label="Command output" />
```

Unmounting this convenience component also unmounts its collector. It retains the
existing source attachment behavior and leaves command lifetime to the source.
