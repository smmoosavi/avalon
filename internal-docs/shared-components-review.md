# Shared component migration review ledger

<!-- Historical record of the migration review. Edit only to correct the record of that review. -->

Scope: migration only, against local base `79490d508324965fde11c1dd631c204e708bd213`. No unrelated work, publishing or main changes.

Workflow: sol-loop; provider Codex, model GPT 6.2 Sol, reasoning effort medium. Default budget three rounds, one review delegate at a time. Usage is not exposed.

Round 1: CHANGES. All 25 Chromium story tests passed in the reviewer run.

| ID | Severity | Outcome |
| --- | --- | --- |
| S1 | blocker | Fixed: concurrent submit accounting uses the root react-wire link ID, so supplied/context wires share the pending count. Browser regression registers handlers through both paths and verifies loading/dirty remain active after the first settles. Reproduced failure before fix. |
| S2 | should | Fixed: CloseOnSuccess retries a success close rejected by a submitting guard once all handlers settle. The linked-wire regression verifies success followed by rejection closes after idle. Reproduced failure with S1 fixed and S2 reverted. |
| S3 | should | Fixed: preserve icon layout while hiding original children during visible loading, including explicitly filled SVGs. Browser regression verifies hidden/restored icon and unchanged button dimensions. Reproduced failure before fix. |
| S4 | nit | Fixed: blocked Escape/backdrop assertions check the open wire directly, preventing exit-transition visibility from masking an incorrect close. |

No findings declined. Later review rounds check these fixes and open findings only.

Round 2: CHANGES. S1–S4 confirmed resolved; all 25 Chromium tests passed.

| ID | Severity | Outcome |
| --- | --- | --- |
| S5 | should | Fixed: CloseOnSuccess skips an already closed wire, preventing duplicate closed notifications after a deferred close followed by the final handler success. Added a two-success browser regression that reproduced two notifications before the one-line guard and expects exactly one. |

After S5, covering checks pass with 26 Chromium stories and 42 Bun tests, production build/smoke and static Storybook build. No findings declined.

Round 3: APPROVE at `2a2d103`. S5 confirmed resolved: the deferred idle close happens once, and final success skips the already closed wire. Reviewer reran all three wire stories in Chromium successfully. No new in-scope findings; S1–S5 are resolved, none declined. Three rounds total with GPT 6.2 Sol, medium effort; usage not exposed. No publishing performed.

Diff size: before review 92 files, 1,894 insertions and 4 deletions; after behavior fixes 93 files, 1,974 insertions and 4 deletions, plus this final documentation-only verdict. The extra file is this ledger.

## Subsequent user clarification

The user clarified that each wire has one useSubmit registration and requested loading logic to live there rather than in submit buttons. The implementation now follows that contract: useSubmit installs useSubmitWireLogic, submit buttons only dispatch/observe, and the concurrent-handler accounting/deferred-close changes discussed in S1/S2/S5 were removed. CloseOnSuccess is restored to its original behavior. The corresponding concurrent stories were replaced by direct/context single-handler lifecycle stories using native buttons and no SubmitButton. The earlier Sol approval applies to the earlier revision; this subsequent change was validated locally, without a new review delegate.

## Entire-branch Sol loop (2026-11-28)

Scope: all of feat/shared-ui-components against local main `79490d508324965fde11c1dd631c204e708bd213`, using `git diff 79490d508324965fde11c1dd631c204e708bd213`. Started at clean `6d8663e`; before review: 108 files, +2,659/−96. Provider Codex, GPT 6.2 Sol, medium effort; usage not exposed. Three-round budget.

Round 1: CHANGES.

| ID | Severity | Outcome |
| --- | --- | --- |
| B1 | should | Fixed: removed the global loading text-color override that also made start/end indicators transparent. The LoadingPositions browser regression reproduces transparent side indicators before the fix and checks spinner/side-label colors afterward; color transitions are disabled in this fixture to avoid observing an intermediate color. |
| B2 | should | Fixed: fit-content now applies only when fullWidth is false. The FullWidth browser regression reproduced a 104.8px button inside a 320px container before the fix and verifies full container width afterward. |

User steering during this loop explicitly requests native MUI loading behavior. Removed the custom delayed-loading hook and icon-hiding wrapper, using Button/IconButton loading/disabled/indicator behavior directly. Legacy progress maps to loadingIndicator; defaultProgress remains exported for caller compatibility. Replaced the fast-request no-spinner assertion with stable dimensions/name and successful completion, and used an inherited-color icon fixture appropriate to native MUI loading. This supersedes the earlier custom-loading requirements and related historical findings. No findings declined.

Round 2: APPROVE at `23e0e86`. B1 and B2 confirmed resolved; no new findings in changes since `6d8663e`. Reviewer reran the three affected Chromium story files: all 14 tests passed. Covering validation after the fixes passed `pnpm check` (42 Bun tests, types/lint/build/production smoke), `pnpm test:storybook` (60 Chromium stories) and `pnpm build-storybook`.

Entire-branch loop complete in two rounds with GPT 6.2 Sol on medium effort. All findings fixed; none declined. Usage not exposed. Diff before review: 108 files, +2,659/−96; after behavior fixes: 107 files, +2,684/−99, plus this documentation-only verdict. No push, merge or PR performed.
