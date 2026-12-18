# Command configuration backend

<!-- Track backend scope, acceptance criteria, and verified completion. Keep frontend progress in the frontend checklist. -->

The backend milestone is complete (steps 1–4). The
[frontend plan](command-configuration-frontend.md) tracks the remaining UI,
verification, and guide updates. The [execution prerequisites](command-execution-prerequisites.md)
have open desktop authentication checks for sudo and Polkit.

References: [workspace tutorial](../../docs/tutorial.md),
[configuration reference](../../docs/configuration-reference.md), and
[implementation proposal](../proposals/command-configuration.md).

## 1. Schema, parser, and validation

Users author YAML, while the application needs validated definitions with useful
errors. This boundary must work without launching commands or saving state.

- [x] Implement versioned schemas for `config.yaml` and command files, matching
  the proposal's TypeScript shape and existing layout types.
- [x] Parse one YAML document; reject unknown fields, duplicate keys, custom
  tags, merge keys, invalid run unions, and unsupported versions.
- [x] Validate IDs, input/command references, environment values, and layout
  geometry. Bound file size, nesting, and alias expansion.
- [x] Apply documented defaults and preserve command declaration order. Report
  filename and source location for errors.
- [x] Verify minimal/full examples and representative invalid files, including
  duplicate IDs, missing references, and invalid layout placements.

Delivered boundary API and Bun YAML findings: [module notes](../../src/shared/command-configuration/README.md).
Validation covers local references, IDs, JSON compatibility, geometry,
normalization and declaration order. The AST-based text parser enforces strict
YAML policy, byte/token/nesting/alias budgets and reports source locations where
available. Tests cover guide examples and parser-policy/resource cases. Bun's
built-in YAML parser was probed first; its loss of duplicate/tag/merge syntax
required an AST-capable dependency to retain the documented contract.

## 2. Configuration directory and project discovery

Projects can live under the default home directory or reference external
directories. Discovery must load both supported command filenames consistently.

- [x] Add `--config-dir`, XDG/default directory resolution, and optional
  `config.yaml` loading. An explicit directory replaces the default.
- [x] Discover immediate local project directories and external registrations;
  reject duplicate project IDs and unavailable project roots.
- [x] Load immediate `commands.yaml` and `*.commands.yaml` files together without
  recursive scanning. Reject duplicate file IDs within a project.
- [x] Support documented relative, absolute, and leading `~/` registration
  paths. A missing default configuration produces an empty project list;
  an explicitly selected directory must exist.
- [x] Use deterministic project/file ordering and verify local, external,
  mixed-filename, empty, and invalid configurations. Discovery executes nothing.

Delivered backend API: [discovery module](../../src/server/configuration/discovery.ts).
Startup validates the selected configuration before listening. The discovery result
retains parsed documents and absolute source paths for later snapshot integration;
active snapshots are published at startup and on successful reload.

## 3. Working directories and supporting scripts

Command files and scripts travel together, but commands may run in a separate
source directory. Their path bases must stay distinct.

- [x] Resolve file `cwd` against its command-file directory, defaulting to that
  directory; support absolute paths and leading `~/`.
- [x] Resolve relative command `cwd` against file `cwd`. Support `./web`,
  `./api`, and parent segments. Absolute paths and leading `~/` override file `cwd`.
- [x] Resolve relative script paths against the command-file directory,
  independently of effective command `cwd`.
- [x] Normalize paths at load time; check command cwd and launch targets at
  manual launch. A missing target must not invalidate configuration loading.
- [x] Verify these bases with configuration and source directories in different
  locations, plus missing cwd/script failures.

Discovery keeps each parsed document alongside its [resolved paths](../../src/server/configuration/paths.ts).
The [manual-launch check](../../src/server/configuration/launch-paths.ts) takes one
command’s paths and the merged target `PATH`. The command manager calls it before launch.

## 4. Active snapshots and definition-based launches

Reloading must not change the meaning of an already-open input prompt or alter
existing runs. The backend must resolve launches from its active definitions.

- [x] Publish fully validated immutable snapshots with revision tokens. Failed
  reloads retain the prior valid snapshot and return diagnostics.
- [x] Expose authenticated definition listing, explicit reload, and launch APIs.
  Launch requests carry definition identity, revision, and supplied inputs.
- [x] Validate requests against one active snapshot; reject stale or removed
  definitions, missing/unknown inputs, invalid strings, and NUL values.
- [x] Resolve executable, shell, and script forms into literal launch data.
  Resolve each input reference into one complete argv or environment value;
  mark all input-derived values for the prerequisite redaction mechanism.
- [x] Pass environment and the sudo or root flag through the command manager.
- [x] Associate each new run UUID with its full definition identity, revision and redacted
  launch metadata. Definition edits/removal leave existing runs accessible.
- [x] Verify successful launches, stale submissions, failed reloads, shell input
  through env, literal argv, and retained runs after definition removal.

[Active configuration](../../src/server/configuration/active.ts) freezes each successful
discovery under a fresh UUID. Concurrent reload attempts return a conflict.
[Definition launches](../../src/server/configuration/definition.ts) use the same
command manager as raw launches. Authenticated API tests cover stale and malformed
submissions, retained live runs, literal inputs, redaction and fake askpass failure.

## Deferred work

### 7. Saved application preferences

Defer this step until the frontend establishes which selections users need
to restore. It is outside the completed backend milestone.

User-authored YAML remains authoritative. SQLite is only for application-owned
preferences, not a second editable copy of definitions or fresh inputs.

- [ ] Wire the existing SQLite DocumentStore into server startup and cleanup;
  create the XDG/default state directory before opening its database.
- [ ] Scope preferences by configuration directory and project ID. Persist the
  agreed UI selections without storing input values or parsed definitions.
- [ ] Restore preferences only when their referenced projects/files still exist.
  Verify persistence across restart and safe fallback for removed references.

## Outside v1

Uploads/import archives, automatic triggers, concurrency policies, retries,
dependencies/readiness, restarts, scheduling, secret storage, template languages,
cross-file command references, and persisted run/output history remain outside v1.
