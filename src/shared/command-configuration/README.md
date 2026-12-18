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
`root: true` with environment overrides.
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

## Text API and YAML policy

`parseConfig(text, filename)` and `parseCommandFile(text, filename)` return the
same safe results as the value validators. They accept one YAML 1.2 document
using the core scalar schema, reject duplicate/merge keys, custom/non-JSON tags,
non-string mapping keys, non-finite numbers and unsupported versions, then apply
ArkType validation. Standard JSON-compatible tags such as `!!str` are accepted.
Quoted strings and shell block scalars are preserved as parsed scalar values.

Probed [Bun's documented YAML API](https://bun.com/docs/runtime/yaml) and installed
Bun 1.4.4 before adding any YAML dependency. The public API offers `parse` and
`stringify`, without an AST or parse-policy options:

- Duplicate mapping keys silently overwrite earlier values.
- Custom tags are discarded; merge keys are applied and disappear.
- Multiple documents return an array, indistinguishable from a sequence value
  without source metadata (both are invalid configuration roots regardless).
- Aliased collections share identity and may be cyclic. Nesting through 1,024
  levels was accepted. Postparse traversal can bound application work, but cannot
  prevent parser allocation or guarantee parser-time resource limits.
- Syntax errors provide a generic message, without YAML source coordinates.
  Error `line`/`column` properties point to the JavaScript call site, not YAML.
  Semantic source mapping is unavailable.

`bun-yaml.test.ts` records the relevant behavior and validates guide examples.
The `yaml` dependency preserves the documented rejection rules using syntax
information that Bun discards. The production boundary uses its
lexer, CST parser, composer and AST, with no custom YAML scanner.

Limits: `MAX_FILE_BYTES` is 1 MiB of UTF-8 before parsing; lexer tokens are
bounded to `MAX_NODES * 16`; the CST parser stack is bounded to `MAX_DEPTH + 2`
before recursive AST composition. AST traversal enforces `MAX_DEPTH` (64 field/
index segments), `MAX_NODES` (20,000 visited values), `MAX_ALIASES` (100 expanded
alias occurrences), and rejects cycles before conversion to JavaScript. The
library's separate alias heuristic is disabled after the bounded AST walk. That walk
counts alias targets again at each occurrence, bounding expanded work. These
limits bound accepted inputs and application work, not an exact parser memory
or CPU quota. The parser still allocates a bounded source/CST before checking
AST node count. The value validators independently enforce depth/node limits.

Text diagnostics use parser offsets and line tracking for one-based locations.
A semantic failure points to its value, or the nearest containing node when a
required field is absent. Aliased fields point to the alias occurrence. Syntax
errors have an empty field path and the parser's source location. Oversized files
and unexpected parser/conversion failures omit locations when no precise source
offset is available. Plain value validation never claims source locations.
