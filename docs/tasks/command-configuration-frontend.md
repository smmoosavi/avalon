# Command configuration frontend

The [backend milestone](command-configuration-feature.md) is complete. Start
with a manual launch from a simple command list, then add prompts and project
navigation. [Saved preferences](command-configuration-feature.md#7-saved-application-preferences)
remain deferred until the UI needs are known.

## Launch configured commands without inputs

- [ ] Use the authenticated [definitions API](../../src/server/router.ts) to
  load the active snapshot with `definitions.list`. Show configured commands
  and enable Run for commands with no declared inputs.
- [ ] On Run, call `definitions.launch` with the displayed snapshot's `revision`,
  the full `definition` (`directory`, `projectId`, `fileId`, `commandId`), and
  `inputs: {}`. Select the returned run ID in the existing output viewer.
- [ ] Verify that listing alone launches nothing, Run starts one command,
  and a stale revision requires refreshing definitions and a new user action.

## 5. Fresh-input prompts

Values such as TOTP codes must be requested on every launch and must never
become defaults, saved configuration, or retained browser state.

- [ ] Prompt for all declared required string inputs; mask `secret: true` and
  preserve leading zeroes. Cancel launches nothing.
- [ ] Submit the displayed definition's identity and revision. If stale, require
  a fresh prompt rather than silently retrying with the supplied values.
- [ ] Clear supplied values after completion, cancellation, or failure; exclude
  them from persistent state and retained mutation/debug data.
- [ ] Prevent accidental double submission; deliberate repeated runs may overlap.
- [ ] Verify fresh values on rerun, cancellation, masking, stale prompts, and
  failed launches without input retention.

## 6. Project navigation and command viewers

The reusable layout library arranges content but does not execute commands.
Application viewers must connect definitions to their individual runs.

- [ ] Add project/file navigation, configuration errors, and explicit Reload
  via `definitions.reload`. Show diagnostics and keep the last valid snapshot
  on reload failure.
  Keep each file's layout and local references scoped to that file.
- [ ] Register command viewers with the existing layout provider; reuse output,
  run selection, and Stop behavior.
- [ ] Without a layout, generate horizontal tabs in command declaration order,
  labeled by title and keyed by stable command IDs.
- [ ] Keep all commands available through a command list and all retained runs
  through a run list, including runs whose definitions were removed.
- [ ] Clear a viewer's selected run when its full definition identity no longer
  matches the target. Tab mounting/selection and reload never launch commands.
- [ ] Verify multiple files, repeated command references, hidden tabs, omitted
  commands, and definition/viewer changes during live runs.

## Frontend verification and guides

- [ ] Cover the launch, prompt, navigation, and viewer scenarios above with
  [Storybook interaction tests](../../README.md#storybook-browser-tests).
  Run them in Chromium with `pnpm test:storybook` and build with `pnpm build-storybook`.
- [ ] Run `pnpm check`, including parser and backend/API tests. Keep native GUI
  sudo verification in the [execution prerequisites](command-execution-prerequisites.md#5-native-askpass-integration).
- [ ] Update the [configuration guide](../configuration-files.md) and
  [command-file guide](../command-file-schema.md) to match delivered behavior.
  Remove proposed-status notices only for implemented parts.
