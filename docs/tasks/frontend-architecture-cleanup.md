# Frontend architecture cleanup

<!-- Track cleanup work and acceptance criteria between dashboard Phases 1 and 2. Update as tasks are completed or scope changes. -->

Complete this work before [Phase 2 — Shared Filler](command-configuration-frontend.md#phase-2--shared-filler).
Preserve the Phase 1 dashboard behavior. Leave `JsonViewer` and `LayoutTabs` unchanged.

## 1. Document component responsibilities

- [x] Update [UI practices](../../.agents/skills/ui-practices/SKILL.md) with the
  same principle for components, hooks, and providers. High-level code composes
  other units with minimal logic. Low-level code owns one focused behavior and
  may contain detailed logic.
- [x] Document that consumers can require a context without knowing how it is
  provided. Keep feature-specific providers within the feature. Keep cohesive
  behavior together even when its implementation is lengthy.

## 2. Simplify application startup and authentication

- [x] Limit `main` to mounting React, `AppProviders` to composing application-wide
  providers, and `App` to composing `AccessTokenGuard` and `Dashboard`.
- [x] Give authentication state and token rejection a dedicated owner. Handle
  invalid tokens centrally, including errors wrapped by tRPC. Let the guard
  read access state from context and decide whether to mount its children.
- [x] Provide authenticated API access through context. Keep tRPC procedure
  adaptation and per-request error handling out of the composition components.
  Adding an authenticated operation should require no changes to `App` or `main`.
- [x] Supply Storybook fixtures through the same contexts. Verify that `App`
  needs neither token nor definitions props.

## 3. Move the dashboard into its feature directory

- [x] Move the temporary dashboard UI to `src/client/dashboard/Dashboard.tsx`.
  Compose `DashboardDataProvider` and the content there. Have the data provider
  obtain its API dependency from context.
- [x] Keep the JSON inspection view and Reload control together for now.
  Defer the full dashboard structure to Phase 3.

## 4. Remove the obsolete CommandRunner

- [ ] Replace the runner in the guard stories with a small child that makes
  mounting and unmounting observable.
- [ ] Record relevant runner scenarios in the [Phase 5 checklist](command-configuration-frontend.md#phase-5--launch-configured-commands-without-inputs)
  before deleting its stories. Include switching while Stop is pending,
  reattaching to existing runs, and output completion when metadata fails.
- [ ] Remove `CommandRunner` and its stories. Preserve `CommandOutputSource`
  and `LiveTerminal` for configured commands.
- [ ] Move or replace the shell command helper used by the
  [backend API test](../../src/server/commands/api.test.ts) so the test retains
  coverage without importing the removed feature.

## 5. Verify and resume the dashboard plan

- [ ] Verify missing and rejected tokens prevent protected content from
  rendering. Cover access changes and invalid tokens during list and reload.
- [ ] Verify initial loading and successful reload display the expected model,
  failed configuration reload retains the last valid model with diagnostics,
  and neither listing nor reloading launches a command.
- [ ] Run `pnpm check`, `pnpm test:storybook`, and `pnpm build-storybook`.
- [ ] Mark the cleanup complete in the frontend checklist and resume Phase 2.
