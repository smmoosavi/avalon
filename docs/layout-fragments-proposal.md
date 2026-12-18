# Layout fragments

<!-- Explain the proposed fragment syntax, identity rules and resolution model. Update when those decisions or their rationale change. -->

Avalon currently requires a complete inline layout tree. This proposal lets
authors move a viewer or a whole subtree into a named section of the same
layout. A reader can see the arrangement of panels first, then look up the
details of any panel by name.

The design works independently of the file format. The
[implementation plan](tasks/layout-fragments-and-toml.md) introduces fragments
with the existing YAML loader first. Examples here use the intended final
[TOML configuration](toml-configuration-proposal.md).

## Example

A workspace has two services side by side above a test panel. The services
form a named group. The test viewer stays inline and keeps its explicit ID.

```toml
version = 1
id = "development"

[commands.api]
run.shell = "bun run api"

[commands.web]
run.shell = "bun run web"

[commands.tests]
run.executable = "bun"
run.args = ["test"]

[layout]
id = "workspace"
type = "stack"
options.direction = "vertical"
items = [
  { size = "2fr", content = { ref = "services" } },
  {
    size = "1fr",
    content = {
      id = "test-panel",
      type = "viewer",
      kind = "command",
      options.commandId = "tests",
    },
  },
]

[layout.fragments.services]
type = "stack"
options.direction = "horizontal"
items = [
  { size = "1fr", content = { ref = "api" } },
  { size = "1fr", content = { ref = "web" } },
]

[layout.fragments.api]
type = "viewer"
kind = "command"
options.commandId = "api"

[layout.fragments.web]
type = "viewer"
kind = "command"
options.commandId = "web"
```

The resolved tree has five node IDs. The root is `workspace`, its children
are `services` and `test-panel`, and the two children of `services` are
`api` and `web`. Renaming a fragment changes its node ID. The command it
displays changes only if the viewer's target changes.

## Authoring rules

| Location | Rule |
| --- | --- |
| Root `layout` | Keep an ordinary inline node with a required `id`. Only this node can declare the optional `fragments` map and root `height`. |
| `layout.fragments.<name>` | Define a viewer, stack, grid or tabs node. Its name supplies its ID. Reject an explicit `id` even if it matches the name. |
| Stack, grid or tab item `content` | Supply an inline node with an explicit ID or exactly `{ ref = "name" }`. This also applies inside fragments. |
| Placement | Keep size, grid coordinates, spans, tab IDs and labels on the enclosing item. Keep wrappers on the node they decorate. |
| Scope | Resolve names only in the owning layout's map, regardless of declaration order. A fragment may refer to another fragment. |

Use the existing ID syntax, `[a-z][a-z0-9_-]*`. All inline node IDs and
fragment names share one namespace per file. Tab item IDs remain unique
within their tab group. Command IDs have their own namespace, so a viewer
named `api` can display the command named `api`.

Each fragment may appear **at most once in the tree reachable from the root**.
Unused declarations still reserve their IDs and must pass structural and
semantic validation. Their references do not count toward single use.

For example, both `services` and an unused `compact` group can reference
`api`. An author can switch the root between the two arrangements while
editing. Placing both groups in the active layout would display `api` twice
and fails validation.

## Why single use

The [layout renderer](../src/shared/command-layout/Layout.tsx) uses IDs as
React keys. The [dashboard](../src/client/dashboard/LayoutPreview.tsx) uses
viewer IDs to look up resolved commands. Placing the same subtree twice
would duplicate every ID inside it. Single use preserves the current identity
rules without generating IDs from array positions or introducing per-instance
namespaces.

Two panels can still follow the same command. Give each viewer a distinct
node ID and use the same `options.commandId` in both. Keep the existing
viewer syntax, including `kind = "command"` and optional cross-file or
cross-project targets. There is no viewer shorthand, parameter substitution,
property override or cross-file fragment import.

## Resolution and errors

Resolve fragments at the configuration boundary before publishing a snapshot.
The dashboard continues to receive the existing tree of ordinary nodes.

1. Validate source shapes and collect names and explicit IDs across the root
   and every declaration. Use the same node fields, wrappers and placement
   rules for inline and extracted nodes, including grid bounds and tab IDs.
2. Check every reference against the complete map. Reject unknown names and
   cycles even in disconnected declarations. Visiting a declaration for
   validation does not count as placing it.
3. Traverse from the root. Record the first reachable reference to each name.
   On a second use, report both source paths and stop expanding that branch.
   Replace each accepted reference with its target, assigning the fragment
   name as the node ID. Omit the declaration map from the result.
   Bound traversal before descending so a long chain of shallow declarations
   cannot bypass the existing depth and value limits.
4. Resolve command viewers only in the resulting tree. Preserve
   source paths for diagnostics even when a node moved during expansion.

| Example error | Suggested diagnostic |
| --- | --- |
| Unknown fragment | `layout.items[0].content.ref` — Unknown fragment "services". |
| Second use | `layout.items[1].content.ref` — Fragment "api" already used at `layout.items[0].content.ref`. |
| Indirect cycle | `layout.fragments.tools.items[0].content.ref` — Fragment cycle: services → tools → services. |
| Explicit fragment ID | `layout.fragments.api.id` — Remove this field. The fragment name supplies the ID. |

A missing fragment prevents construction of the layout and fails the load.
A missing command target still leaves only its viewer unresolved. A failed
reload keeps the last valid snapshot and leaves running commands alone.
