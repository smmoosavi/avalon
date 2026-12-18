# Command configuration boundary

<!-- Document the parser and validation API for developers. Update for changes to types, limits, diagnostics, or usage. -->

`schemas.ts` exports fluent ArkType runtime schemas and their inferred types for
v1 config, command files, commands, run alternatives, input references and
recursive command layouts. Recursive scope names connect layout nodes. Layout
sizes map to the renderer's `LayoutSize`; tests check compatibility with `Layout`.
The root layout also accepts an optional `height` as a nonnegative viewport
multiple or a `LayoutSize` string. The dashboard defaults to 0.75 when omitted.
Commands accept optional booleans `sudo` for preauthentication and `root` for
whole-command elevation. Validation rejects enabling both or combining
`root = true` with environment overrides.
Schemas reject undeclared keys; they do not resolve references or touch disk.

`validateConfig(value: unknown, filename)` and
`validateCommandFile(value: unknown, filename)` return a `Result<T>`:
`{ ok: true, value }` or `{ ok: false, errors: Diagnostic[] }`.
Use these functions for untrusted values, rather than calling a schema alone.
They check JSON compatibility, finite numbers, depth/node limits, local IDs,
input references, viewer reference shapes and grid bounds. Defaults include titles from IDs, argv `[]`, input
`secret: false`, gap `8`, and spans `1`. Config projects default to `{}`.
Omitted commands default to `{}` for layout-only files. Command map insertion
order is retained. Relative paths remain literal strings.

Diagnostics contain `filename`, a path of field names/indexes, `code`, and
`message`. Locations are optional and must come from the text parser. Cross-file
identity collisions and filesystem existence belong to later aggregation and
launch stages. No definition executes anything.

After discovery, call `resolveCommandViewer(snapshot, owner, options)` for each
viewer. Pass the layout's `{ projectId, fileId }` as owner. The result includes
the full requested `definition` and a `target` containing the file and command,
or `undefined` for a miss. Resolve again with the new snapshot after reload.

## Source and resolved layouts

`CommandFile` describes the source schema. When a layout is present,
`layoutSourceSchema` requires `layout.root` and accepts optional siblings
`layout.height` and `layout.fragments`. The root and each item's content
accept an inline node or exactly `{ ref: name }`. Each fragment name supplies
its node ID.
`validateCommandFile` returns a `ValidatedCommandFile` on success. Its optional
`CommandLayout` contains only ordinary nodes, with references expanded and
the declaration map removed. The resolved root carries the optional height.

[Resolution](fragments.ts) checks IDs, grid bounds, tab IDs, unknown references
and cycles across all declarations. Only expansion from the root counts toward
single use, so unused alternatives can share fragments. A second reachable use
reports the offending source path and includes the first path in the message.
Missing fragments fail validation. Command lookup happens later through
`resolveCommandViewer` and can leave an individual viewer unresolved.

## Text API and TOML policy

[Discovery](../../../docs/configuration-reference.md#configuration-discovery) reads optional `config.toml`
and project files named `commands.toml` or `*.commands.toml`. Call
`parseConfig(text, filename)` or `parseCommandFile(text, filename)` on fresh
text at startup and reload. Both return the same results as the value validators.

Discovery resolves relative file `cwd` from the command file directory and
relative command `cwd` from the file's working directory. Both accept absolute
paths and leading `~/`. Relative scripts always use the command file directory.

1. Reject files over `MAX_FILE_BYTES` (1 MiB of UTF-8) before parsing.
2. Parse with `Bun.TOML.parse` on Bun 1.4.4 or newer. Bun rejects duplicate
   keys and invalid table redefinitions.
3. Inspect raw values before ArkType validation and normalization. Reject
   dates, times, non-finite numbers and other non-JSON values. Enforce
   `MAX_DEPTH` (64 field/index segments) and `MAX_NODES` (20,000 values).
4. Apply the same depth and value limits independently during layout expansion,
   counting defaults and measuring depth at the destination. These checks
   bound application work after parsing. Bun can allocate memory before them.

Size and syntax errors have an empty field path. Syntax errors preserve Bun's
message. Schema and semantic diagnostics use source paths where available,
including inside fragment declarations. The parser omits line and column
numbers because Bun's error coordinates identify the JavaScript call site.

See the [Bun parser probes](bun-toml.test.ts), [guide tests](guides.test.ts)
and [fragment tests](fragments.test.ts).
