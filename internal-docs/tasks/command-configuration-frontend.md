# Command configuration frontend

<!-- Track dashboard phase progress and acceptance criteria here, including intermediate milestones. Keep design rationale in the dashboard proposal. -->

The [backend milestone](command-configuration-feature.md) is complete. Follow
the [dashboard plan](../proposals/command-frontend.md) for phase order and design
decisions. [Saved preferences](command-configuration-feature.md#7-saved-application-preferences)
remain deferred until the UI needs are known.

## Phase 0 — Configuration changes

- [x] Support commands-only, layout-only, and combined files. Validate local,
  cross-file, and cross-project reference shapes. Allow missing targets to load.

## Phase 1 — Dashboard data

- [x] Load the active snapshot with the authenticated [definitions API](../../src/server/router.ts)
  using `definitions.list`. Show the dashboard model in `JsonViewer`.
- [x] Add explicit Reload via `definitions.reload`. Show diagnostics and keep
  the last valid snapshot on reload failure.

## Before Phase 2 — Frontend architecture cleanup

- [x] Complete the [frontend architecture cleanup](frontend-architecture-cleanup.md)
  and verify that Phase 1 behavior is preserved.

## Phase 2 — Shared Filler

- [x] Build `Filler` with optional children, centering, and theme-aware styling.
  Verify sizing and alignment in Storybook.

## Phase 3 — Dashboard structure

- [x] Stack projects and their titled layout items vertically with collapse
  controls and `Filler` bodies. Omit projects without layouts and handle an
  empty dashboard. Never generate a fallback layout.
- [x] Default layout bodies to 75% of the viewport height. Verify root
  `layout.height` overrides with viewport multiples and size strings on reload.

## Phase 4 — Layout previews

- [x] Register preview viewers with the existing layout provider. Show command
  configuration in place, keeping unresolved-reference errors local to each viewer.
- [x] Verify multiple files, cross-project and repeated references, hidden tabs,
  omitted commands, and recovery after reload.

## Phase 5 — Launch configured commands without inputs

- [x] Show command viewers with Run enabled for commands with no declared inputs.
- [x] On Run, call `definitions.launch` with the displayed snapshot's `revision`,
  the full `definition` (`directory`, `projectId`, `fileId`, `commandId`), and
  `inputs: {}`. Show the new run in every viewer of that command.
- [x] Verify that listing alone launches nothing, Run starts one command,
  and a stale revision requires refreshing definitions and a new user action.

- [x] Automatically show the latest run matching the full definition identity,
  with live output and Stop. Omit the inline run picker and Detach action.
- [x] Open History in a modal with a vertical tab for each matching run.
  Verify empty history, completed output, live updates and keyboard navigation
  without changing the dashboard’s latest run or starting or stopping commands.
- [x] Mark running tabs and show an indicator on History while any matching run
  is running. Verify Stop targets the chosen run and isolates errors across
  tab changes, including when a request is pending.
- [x] Verify that tab changes and reload never launch commands, and that
  changing definitions or viewers leaves live runs accessible.
- [x] Verify duplicate submissions during a pending launch start only one run.
  Stream output incrementally and preserve it after a failed launch or stream
  disconnect while access remains valid.
- [x] Follow new runs without stopping earlier ones. After expanding a project
  or reloading, show the latest run, including retained output, output produced
  while collapsed, and exit status without relaunching.
- [x] Follow a newer run while Stop is pending. Verify Stop targets only the original
  run, any failure appears only for that run, and the latest run can
  be stopped after the request settles.
- [x] If run metadata fails to refresh during output completion, keep the
  retained output and final exit status visible and disable Stop.

## Phase 6 — Fresh-input prompts

Values such as TOTP codes must be requested on every launch and must never
become defaults, saved configuration, or retained browser state.

- [x] Prompt for all declared required string inputs; mask `secret: true` and
  preserve leading zeroes. Cancel launches nothing.
- [x] Submit the displayed definition's identity and revision. If stale, require
  a fresh prompt rather than silently retrying with the supplied values.
- [x] Clear supplied values after completion, cancellation, or failure; exclude
  them from persistent state and retained mutation/debug data.
- [x] Prevent accidental double submission; deliberate repeated runs may overlap.
- [x] Verify fresh values on rerun, cancellation, masking, stale prompts, and
  failed launches without input retention.

## Phase 7 — Dashboard refinements

- [x] Keep all commands available through a command list and all retained runs
  through a run list, including runs whose definitions were removed.
- [x] Evaluate status summaries, maximize controls, and saved preferences.
  Keep per-run status and running indicators. Consider an active count on **Runs**
  if scanning long lists becomes difficult. The list dialogs already give output
  more space. Defer maximize until larger layouts need it, and revisit saving
  collapsed projects only if repeated setup becomes a problem. Never save inputs.

## Frontend verification and guides

- [x] Cover the launch, prompt, navigation, and viewer scenarios above with
  [Storybook interaction tests](../../src/client/App.stories.tsx).
  Run them in Chromium with `pnpm test:storybook` and build with `pnpm build-storybook`.
- [x] Run `pnpm check`, including parser and backend/API tests. Keep native GUI
  sudo verification in the [execution prerequisites](command-execution-prerequisites.md#5-native-askpass-integration).
- [x] Update the [workspace tutorial](../../docs/tutorial.md) and
  [configuration reference](../../docs/configuration-reference.md) to match delivered behavior.
  Remove proposed-status notices only for implemented parts.
