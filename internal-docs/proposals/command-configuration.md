# Command configuration: implementation proposal

<!-- Update configuration architecture and rationale when design decisions change. Track delivery in internal-docs/tasks/. -->

Status: v1 schemas, strict parsing, startup discovery, path normalization and
manual-launch path checks are implemented. Active snapshots, reload and
definition-based execution are available through the backend API. User-facing format and behavior are specified in
[Workspace tutorial](../../docs/tutorial.md) and
[Configuration reference](../../docs/configuration-reference.md).

## Ownership and persistence

YAML files and supporting scripts are authoritative. Keep parsed definitions in
memory; do not maintain a second editable copy in SQLite.

Use the existing generic DocumentStore for application state. Server startup
creates the state directory, owns the SQLite connection, and closes it during
cleanup. Scope project state by configuration directory and project ID. Current
run metadata and terminal output remain in memory; disk history is deferred.

## Configuration snapshots and paths

Discover immediate project directories, combining them with explicit external
references. Within each project, load immediate `commands.toml` and
`*.commands.toml` files. Both forms may coexist. Resolve relative file `cwd`
from the command file directory and relative command `cwd` from file `cwd`.
Both accept absolute paths and leading `~/`. Script paths remain relative
to the command file directory.
Validate project roots and normalize paths during loading. Check missing or unusable command cwd,
scripts, executables, and interpreters on manual launch, not configuration load.
Bare launch names use the target's merged `PATH`; relative executable/interpreter
paths resolve against effective command cwd.

Publish a completely validated configuration as one immutable snapshot with a
revision token. Reload failure leaves the prior snapshot active.

Definition identity is `(configuration directory, projectId, fileId, commandId)`.
File renames preserve the embedded file ID. Every launch creates a separate run
UUID and retains its definition identity, snapshot revision and redacted launch metadata. Edits
affect future launches only.

## Launch boundary and fresh inputs

Submit definition identity, active configuration revision, and input values.
The server validates and resolves them against one active snapshot before
launching. Reject stale or removed definitions and require a fresh prompt.

Keep resolved spawn data separate from public run metadata. Never persist
supplied inputs. Redact every input-derived argv and environment entry in
metadata and application logs, regardless of the input's secret flag. Reject
NUL before spawning. Launch errors must not expose supplied values or raw spawn
causes. Terminal output is not automatically scrubbed.

Executable form maps to literal executable + argv. Shell form maps to
`/bin/sh` with `['-c', shell]`. Script form maps to its interpreter with the resolved
absolute script path followed by literal argv. Resolve environment overrides
without introducing string interpolation.

## Sudo launch sequence

For `sudo: true`, use one PTY launch: run `sudo -A true` with the backend
environment, then execute the target only on success, preserving the session
leader. Pass target argv literally; never construct shell source from inputs.
This lets a program invoke sudo for individual operations. Polkit authorizes
the program it launches and cannot populate sudo's credential cache.
Apply command environment overrides and supplied inputs only to the target,
after authentication. Reserve `SUDO_ASKPASS` from command overrides.

Target Ubuntu with GNOME. Respect inherited `SUDO_ASKPASS` and sudo's configured
helper. Use Zenity as the only automatic fallback to avoid desktop-specific
probing and requests to inhibit keyboard shortcuts. Keep privilege decisions
in launch preparation. The command manager handles process lifetime and cleanup.
A private per-run script executes Zenity with `--password` because sudo accepts
only a helper path. Its output goes directly to sudo. If authentication
needs a helper and none is available, fail the launch. The helper needs access
to the backend machine's graphical session. Do not renew credentials during the
run or elevate the entire target implicitly.

## Whole-command elevation

Use `root: true` for explicit whole-command elevation through Polkit. Keep
both flags definition-only and mutually exclusive. Resolve bare targets from
system directories and pass the program and arguments directly to
`/usr/bin/pkexec --disable-internal-agent` to prevent terminal password prompts.
Reject command environment overrides because Polkit resets the environment.
Preserve the original argument indexes for redaction and record the selected
mode in run metadata.

## Viewers and run retention

Reuse the existing `type/options/items` layout shape and built-in wrappers.
Resolve local, cross-file and cross-project viewer references against the full
snapshot. Missing targets affect only their viewer. Layouts never execute
commands, including when hidden tab panels mount.

Preserve YAML declaration order during normalization. Only explicit layouts
contribute dashboard items. Each viewer follows the latest run matching its
full definition identity. Keep all runs reachable through the run
list after definitions or viewers are removed. UI launch guards prevent accidental
double submission; deliberate repeated launches may overlap.

## TypeScript shape

The types below show the resolved layout after expanding
[`layout.root` and fragment references](layout-fragments.md).
Runtime validation is also required.

```ts
import type {
  LayoutSize,
  WrapperDefinition,
} from '../../src/shared/command-layout/types'

type InputRef = { input: string }
type Value = string | InputRef

type Run =
  | { shell: string; executable?: never; args?: never;
      script?: never; interpreter?: never }
  | { executable: string; args?: Value[]; shell?: never;
      script?: never; interpreter?: never }
  | { script: string; interpreter: string; args?: Value[];
      shell?: never; executable?: never }

type Command = {
  title?: string
  cwd?: string
  env?: Record<string, Value>
  inputs?: Record<string, { label: string; secret?: boolean }>
  sudo?: boolean
  root?: boolean
  run: Run
}

type Node = { id: string; wrap?: WrapperDefinition[] }
type CommandLayout = Node & (
  | { type: 'viewer'; kind: 'command'; options: { commandId: string } | { projectId?: string; fileId: string; commandId: string } }
  | { type: 'stack';
      options: { direction: 'horizontal' | 'vertical'; gap?: number };
      items: { size: LayoutSize; content: CommandLayout }[] }
  | { type: 'grid';
      options: { columns: LayoutSize[]; rows: LayoutSize[]; gap?: number };
      items: { column: number; row: number; columnSpan?: number;
        rowSpan?: number; content: CommandLayout }[] }
  | { type: 'tabs';
      options: { label: string; orientation: 'horizontal' | 'vertical' };
      items: { id: string; label: string; content: CommandLayout }[] }
)

type CommandFile = {
  version: 1
  id: string
  title?: string
  cwd?: string
  commands?: Record<string, Command>
  layout?: CommandLayout & { height?: number | LayoutSize }
}
```

## Validation and implementation boundary

Step 1 is delivered in the [boundary module](../../src/shared/command-configuration/README.md),
using fluent ArkType and an AST-based YAML parser. The module notes document the
Bun parser assessment, diagnostic locations and explicit resource budgets. No
path resolution, persistence or execution is included in that shared module.
Backend [discovery](../../src/server/configuration/discovery.ts) adds directory
selection, filesystem loading and cross-file/project identity checks.

Reject unsupported versions, unknown fields, duplicate YAML keys, custom tags,
merge keys, non-JSON values, invalid run unions, malformed viewer references,
and missing input references. Bound
file size, nesting, and alias expansion. Report source locations.

Require IDs matching `[a-z][a-z0-9_-]*`, a nonempty command map or a layout, nonempty launch
paths/text, and valid environment names and string values without NUL. Layout
node IDs must be unique per file; tab item IDs must be unique per group. Validate
track sizes, nonnegative gaps, and grid placements/spans within declared tracks.

Implementation order:

1. Schema, parser, normalization, and validation; no execution side effects.
2. Project discovery and atomic configuration snapshots with revision tokens.
3. Definition-based launch API, environment/input resolution, redacted metadata,
   launch-time path checks, and same-session sudo wrapper/askpass setup.
4. Fresh-input prompts and command viewers, including latest-run tracking across reloads.

Dependencies, readiness, restarts, retry policies, scheduling, secret storage,
and a template language are deferred.
