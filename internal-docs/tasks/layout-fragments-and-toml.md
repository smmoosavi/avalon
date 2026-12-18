# Layout fragments and TOML configuration

<!-- Track implementation order, acceptance checks and progress here. Update checkboxes as work lands. Keep design decisions in the linked proposals. -->

Follow the [layout fragments](../proposals/layout-fragments.md) and
[TOML configuration](../proposals/toml-configuration.md) proposals. Keep
the v1 command model, resolved layout types and dashboard behavior stable.

Implement in order. Include tests with each behavior change. Write the
user-facing examples once, in phase 4. The dashboard model test reads the
fixtures and parser tests read the guides, so keep phases 2–4 together for
integration. Run focused tests during the switch and the full suite before
merging. Keep the fixture and guide checks enabled.

## Phase 1 — Resolve layout fragments with the YAML loader

- [x] Extend the source schema in [command-configuration](../../src/shared/command-configuration/)
  with root-only fragments and exact reference objects in stack, grid and
  tab content. Keep root height, wrappers and placement fields in their
  existing locations. Reject explicit fragment IDs.
- [x] Validate all declarations, including unused ones. Check the shared
  node ID namespace, tab IDs, grid bounds, unknown references and cycles.
  Handle long disconnected chains without exhausting the call stack.
- [x] Expand from the root only. Permit two alternative groups to reference
  the same fragment when only one group is reachable. Test switching groups
  and activating both. On duplicate use, report both original reference paths.
- [x] Enforce depth and value limits during expansion. Preserve diagnostic
  paths and available YAML locations. Publish only ordinary nodes with
  fragment names as IDs. Compare an expanded layout with its inline equivalent.
- [x] Test nested and forward references, missing command targets, and
  failed reloads retaining the prior snapshot and active runs. Keep the
  resolution tests independent of YAML syntax so they survive phase 2.

## Phase 2 — Switch parsing and discovery to TOML

- [x] Characterize Bun TOML parsing on the minimum supported Bun version.
  Cover multiline inline tables, trailing commas, dotted keys, command order,
  literal scripts, mixed argument arrays, invalid redefinitions, dates,
  times, non-finite numbers and available error locations.
- [x] Replace the YAML parser with explicit Bun TOML parsing on load and
  reload. Enforce 1 MiB before parsing, then reject unsupported values and
  enforce 64 levels and 20,000 values before schema validation. Retain the
  resolved layout limits and filename and field-path diagnostics.
- [x] Discover only `config.toml`, `commands.toml` and `*.commands.toml`.
  Preserve optional app configuration, local and external projects, file
  order, path resolution and embedded IDs. Verify YAML files are ignored.
- [x] Port parser, discovery, reload, API and smoke test inputs to TOML.
  Verify fragments use the same resolver and a failed reload retains the
  active snapshot. Remove YAML-specific code, tests and the direct dependency.
  Update the pnpm lockfile. Leave repository fixtures and guides to phases 3–4.

## Phase 3 — Convert the example workspace

- [x] Convert [fixtures/main](../../fixtures/main/) and
  [fixtures/other](../../fixtures/other/) to TOML. Keep the external project
  link, command behavior, scripts, IDs and viewer order intact.
- [x] Extract named groups and viewers from the larger layout. Keep some
  inline content and demonstrate nested references, stacks, grids and tabs.
- [x] Run the [dashboard model test](../../src/client/dashboard/model.test.ts)
  and verify the built app with `./avalon --config-dir fixtures/main`.
  Check local and external viewers resolve and Reload preserves the layout.

## Phase 4 — Publish the final configuration examples

- [x] Require `layout.root` for layouts. Cover inline nodes and fragment
  references as roots, with optional `layout.height` alongside the root.
- [x] Update the [quickstart](../../README.md), [workspace tutorial](../../docs/tutorial.md),
  [configuration reference](../../docs/configuration-reference.md) and [module README](../../src/shared/command-configuration/README.md)
  for TOML discovery, syntax, validation limits and diagnostic precision.
- [x] Document inline layouts, fragment identity, reachable single use,
  unused alternatives and the different outcomes for missing fragments
  and missing commands. Include a complete runnable example.
- [x] Verify the quickstart and complete guide examples with the production
  parser. Check links and remaining YAML references in current instructions.
  Retain intentional format comparisons and historical task records.
- [x] Run `pnpm check`, `pnpm test:storybook` and `git diff --check`.
  Confirm the fixture and documentation tests pass together.
