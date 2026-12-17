# Shared components migrated from ptpanel

<!-- Maintain the inventory and public entry points of migrated components. Update when their availability or usage changes. -->

Each directory below exposes its own `src/shared/<module>/index.ts`; import from that boundary. The existing `defer` utility remains unchanged.

| Modules | Public API |
| --- | --- |
| confirm-dialog, modal | ConfirmDialog, ConfirmDialogActions; Modal, ModalProps, ModalControl |
| base-button | BaseButton, BaseIconButton, defaultProgress and props types |
| button-state | ButtonStateProvider, MergeButtonState, useButtonState and individual state/ARIA providers and hooks |
| open-button, close-button, submit-button | Text/icon buttons and their state providers (with original exported props types) |
| open-wire | OpenControl, OpenWireLogic, useOpenWire, context provider/hook, OpenWire and OpenWireFns |
| submit-wire | SubmitControl, useSubmit, useSubmitWire, useSubmitWireLogic, context provider/hook and wire/callback types |
| open-submit | OpenSubmitWireLogic, CloseOnSuccess, DisabledButtonOnSubmitting, DirtyOnSubmitting |
| dirty-control | DirtyControl, DirtyItem, useDirtyItem, useDirtyValue, useIsDirty, useDirtyWire, useOnClean, useDirtyContext and types |
| id-utils | createId, useId |
| terminal-view | TerminalView, Ansi; internal ansi-render.tsx retains ansiRender |
| styles | createStyles, dropProps, mapResponsive, resolveResponsive, useResponsiveValue, useBreakpoint, mergeSx and style types |
| type-brand, delay | Branded; delay |

## Adaptations

- Stable MUI Button and IconButton handle loading directly, including their native indicator, disabled state and layout. The legacy icon `progress` prop maps to `loadingIndicator`, and `defaultProgress` remains exported for compatibility. There is no custom delay or icon-hiding wrapper. The theme uses the default MUI light palette and native variant/size styling, and limits fit-content width to buttons without fullWidth.
- MUI system imports use current public entrypoints/types. `@mui/system@^9.6.0` is direct because responsive utilities import it. `anser@^2.3.5` is the only other new dependency. No lab or Lingui dependency.
- ConfirmDialog keeps configurable labels with plain Cancel/Confirm defaults, and connects its optional title to the dialog accessible name.
- React 19 type-only imports and relative sibling imports replace legacy aliases. Frontend shared code/stories have DOM/JSX typechecking; Bun utility/server tests retain their own environment.
- Each wire has one useSubmit registration. useSubmit installs the loading event bindings; submit buttons only trigger submission and observe state. Loading therefore works without a mounted submit button. Concurrent-handler accounting and deferred success closing were removed after clarifying this contract; CloseOnSuccess retains its original immediate-close behavior. The low-level useSubmitWireLogic export remains available, but must not also be mounted on a wire already managed by useSubmit.
- Original self-contained stories and component groups are retained for SubmitButton, SubmitIconButton, Confirm Dialog, open wire, Ansi and TerminalView. Submit examples keep Simple, Disabled, WithControl and WidthReturnType; confirm examples keep their non-form variants. Icon examples use inline SVGs instead of adding an icon package. Stories requiring local Forminator/Forminator-inputs, routing or application providers remain excluded; focused self-contained interactions cover dirty tracking and lifecycle behavior. No app provider, Relay, Lingui, jsdom harness or standalone frontend test project is copied.
- TerminalView remains a passive preformatted ANSI/text renderer, using React text nodes for untrusted output. No command/backend/session connection is added.

## Verification

`pnpm check` runs typechecking, lint, 42 existing Bun tests, production build and standalone production smoke. `pnpm test:storybook` runs 60 real Chromium story tests for the migrated shared components covering responsive values, single-handler submit success/error/reset through supplied and context wires without submit buttons, nested/isolated dirty scopes and unmount, button context/ARIA/loading/reset, dialog lifecycle/close controls/focus, and ANSI styles/safe text rendering. `pnpm build-storybook` creates the static catalog.

react-wire 0.7.0 declares a React 18 peer range. It is retained without overrides; the above browser tests pass on the installed React 19.3.1. This is demonstrated compatibility for the exercised APIs, not an upstream peer-range update. Lint passes with warnings for the source's combined context/provider exports, the intentional ANSI control-character test regex. Static Storybook build may warn about bundle chunk size.
