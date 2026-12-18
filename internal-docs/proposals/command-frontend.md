# Command dashboard plan

<!-- Update dashboard requirements, phase design, and rationale when decisions change. Record implementation progress in the frontend checklist. -->

The first page is a dashboard. Users can see layouts from several projects at
once, run individual commands, and follow their output. Other pages can wait.
See the [frontend checklist](../tasks/command-configuration-frontend.md) for
implementation progress and detailed launch and input requirements. The
[configuration reference](../../docs/configuration-reference.md) describes the current schema.

## Phase 0 — Update the configuration schema

Allow a command file to declare commands, one layout, or both. Require at least
one of the two. Only explicit layouts create dashboard items. A project with
no layouts contributes no dashboard items.

Commands defined in one file can be referenced by multiple layouts, including
layouts in other projects.

Use separate fields in a command viewer's `options` to identify its target.

| Fields | Where to find the command |
| --- | --- |
| `commandId` | The file containing the layout |
| `fileId`, `commandId` | The named file in the same project |
| `projectId`, `fileId`, `commandId` | The named project and file in the active configuration |

For example, a layout in a dashboard project can show a service from project
`foo` without defining any commands of its own.

```toml
version = 1
id = "monitoring"
title = "Monitoring"

[layout.root]
type = "viewer"
id = "frontend-output"
kind = "command"
options = { projectId = "foo", fileId = "services", commandId = "frontend" }
```

Validate reference syntax during parsing. Resolve targets against the complete
configuration after discovery. A missing project, file, or command affects only
that viewer. Malformed files and duplicate identities still produce configuration
errors. Update schema types, discovery, API consumers, tests, and guides together.

Verify that a layout-only file loads, a commands-only project remains addressable,
and an unresolved viewer can recover after a reload without blocking its siblings.

## Phase 1 — Provide dashboard data

Fetch the authenticated snapshot with `definitions.list`. Derive a dashboard
model that keeps each layout's owning project and file separate from the target
of each viewer. Preserve discovery order and the snapshot revision. Expose the
model to the page and render it with `JsonViewer` for inspection.

Derive the model on the frontend because the snapshot already contains all
projects, files, and commands needed to resolve references across projects.

Add explicit Reload through `definitions.reload`. Keep the last valid snapshot
and show diagnostics if reload fails. On success, resolve references again.
Verify that listing and reloading never launch a command.

## Phase 2 — Build the shared Filler component

`Filler` marks space reserved for content. It fills its parent and uses a muted,
theme-aware background with a subtle inset shadow. Try a faint diagonal pattern
in Storybook and keep it only if the content stays easy to read.

Accept optional `children: ReactNode` for text or custom content, a `center`
boolean that defaults to false and centers both axes when enabled, and MUI `sx`
overrides. Keep the component independent of dashboard data.

Show empty, text, centered, custom-content, and nested examples in Storybook.
Check sizing and alignment in a bounded parent. Use dedicated error messages
for failures.

## Phase 3 — Show the dashboard structure

Stack projects vertically on one scrollable page. Within each project, stack a
separate titled item for every explicit layout. Show the project title and a
collapse control. Use `Filler` for each layout body. Show a clear empty state
when no project has a layout. Each body defaults to 75% of the viewport height.
The root `layout.height` can override it with a viewport multiple or a layout
size string so tall layouts can use more than one screen.

Verify the order and titles with several projects, two layouts in one project,
and a project that only supplies commands. Check collapse and expand behavior.

## Phase 4 — Render layouts with command previews

Use the existing layout provider for nested stacks, grids, tabs, and wrappers.
At each command viewer, show the resolved command configuration in `JsonViewer`.
For a missing target, show its requested identity in that viewer and keep the
rest of the layout usable.

Check nested sizing, scroll containment, repeated references, hidden tabs, and
cross-project lookups. A reload that adds a missing command should replace the
local error with its preview. This phase launches nothing.

## Phase 5 — Run configured commands without inputs

Replace previews with command viewers showing title, status, Run, Stop,
and live output. Connect the existing terminal wire and collector to
the definition and run APIs through a controller. Enable Run for commands with
no declared inputs. Launch the resolved target using its full identity, the
displayed revision, and `inputs: {}`. All viewers of the same definition share output and
automatically follow its most recently launched run, even after completion.
Dashboard Stop targets the latest run. History opens a dialog with one vertical
tab per retained run of that definition, newest first. Only the active history
tab follows output. Browsing earlier runs leaves the dashboard on the latest run.
Mark running tabs and show an indicator on History if any matching run is running.
Stop in the dialog targets the selected run at the time of the click.

Verify repeated and overlapping runs, two viewers of one command, stale revisions,
and reloads during execution. Match runs by the full target identity.
Collapsing a project, switching tabs, or removing a viewer never stops a run.

## Phase 6 — Collect fresh inputs

Prompt before each launch that declares inputs. Mask secret fields, preserve
leading zeroes, and prevent accidental double submission. Cancel starts nothing.
Discard values on completion, cancellation, failure, or stale revision. Require
a fresh user action and new values after a configuration change.

Test reruns, cancellation, stale prompts, and failures. Check that browser
storage and retained mutation or debug data contain no supplied values.

## Phase 7 — Refine the dashboard

Provide access to all commands and retained runs, including commands omitted
from layouts and runs whose definitions were removed. Consider status summaries
and maximizing a layout or viewer. Decide which preferences to restore only
after the dashboard interactions are clear. Keep fresh inputs out of persistence.

## Verification

Each phase should be independently verifiable. Keep tests with the behavior
they cover. Use Bun for schema and API checks and Storybook in Chromium for UI
interactions. Update the user guides as each behavior ships.
