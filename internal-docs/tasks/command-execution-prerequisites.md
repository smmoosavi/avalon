# Command execution prerequisites

<!-- Track execution prerequisites and verification results. Mark manual checks complete only when performed. -->

Manual desktop verification remains open for [sudo](#5-native-askpass-integration)
and [Polkit](#6-whole-command-elevation).

Related: [implementation proposal](../proposals/command-configuration.md).

## 1. Environment overrides

Command files need per-command settings such as application profiles and custom
`PATH`. Use optional `env` on `commands.start` to configure the
launched process.

- [x] Add optional string-to-string `env` overrides to the command start API
  and process launcher; merge over the inherited backend environment.
- [x] Resolve bare executable names using the resulting `PATH`. Preserve
  existing `cwd`, literal argv, shell, and PTY behavior.
- [x] Verify inheritance, overrides, and executable lookup through a custom
  `PATH`. Omitted `env` must preserve current behavior.

No variable removal, interpolation, or `.env` loading is needed.

## 2. Private launch data and public metadata

Fresh inputs such as TOTP codes must reach argv or environment without becoming
saved command details. Use `redact.args` (zero-based indexes) and `redact.env` (names) in
start requests. Only redacted overrides and argv are listed.

- [x] Separate actual spawn argv/environment from retained public run metadata.
- [x] Allow the caller to identify input-derived argv and environment entries
  for redaction, without requiring YAML or input prompts yet.
- [x] Redact these entries from metadata and application logs regardless of
  whether the future input field is masked. Do not retain supplied input values
  in history or persistence.
- [x] Verify the child receives the original values while command listing and
  logs do not expose them.

OS process inspection and command-generated terminal output are not scrubbed.

## 3. Safe validation and launch errors

Runtime inputs can contain invalid process values. Spawn errors may include
rejected values, so redacting normal metadata alone is insufficient. Validate
before launch and keep failure reporting free of supplied inputs.

- [x] Reject NUL in launch strings and environment values before spawning.
  Validate environment names.
- [x] Return useful launch errors without supplied values or raw spawn causes;
  apply the same rule to application logging.
- [x] Verify invalid values, missing executables, and invalid working directories
  produce safe errors and leave no launched target behind.

## 4. Sudo preparation in one PTY

Scripts may call ordinary sudo internally. Preauthentication lets those calls
use cached credentials, but sudo commonly scopes its cache to a terminal/session.
A separate authentication run would not reliably prepare the target's session.

- [x] Add optional `sudo: true` launch support. Run `sudo -A true` first,
  then execute the target only on success, in the same PTY/session with its
  session leader preserved.
- [x] Skip authentication when omitted or false. Verify the read-only example
  calls sudo internally after preauthentication with a stand-in executable.
- [x] Pass target argv literally; never insert it into generated shell source.
- [x] Use the backend environment for authentication. Apply command overrides
  and supplied values only to the target afterward. Reject command overrides
  of `SUDO_ASKPASS`.
- [x] Ensure authentication failure, cancellation, Stop, and backend shutdown
  prevent a pending target from starting and clean up owned processes.
- [x] Verify the shared PTY/session, literal arguments, environment separation,
  and failure/cleanup behavior with controlled test processes.

This authenticates for later sudo calls; it does not elevate the entire target,
renew credentials, or add retry behavior.

## 5. Native askpass integration

The current runner provides output viewing without a password-entry UI. A native
askpass helper supplies that interaction, but it needs a working desktop session.
Process tests alone cannot establish that real GUI authentication works.

- [x] Use inherited `SUDO_ASKPASS` or sudo's system-configured helper. Do not
  require a new application configuration field.
- [x] Support Ubuntu GNOME with Zenity as the only automatic fallback.
  Verify overrides, environment isolation, prompt handling and temporary
  helper cleanup with fake sudo.
- [x] Keep privileged launch decisions out of the command manager.
- [x] Document helper setup and the graphical-session requirement on the backend
  machine. If authentication needs an unavailable helper, fail clearly.
- [ ] On the target system, manually verify real GUI authentication, cancellation,
  and cached authentication for a subsequent ordinary sudo call in the same
  session. Record local sudo-policy limitations and any unverified cases.

Keep real password/GUI checks separate from automated process tests.

## 6. Whole-command elevation

- [x] Support `root: true` through Polkit with the internal terminal agent disabled.
- [x] Verify argument handling, metadata redaction and rejection of conflicting flags.
- [ ] Verify desktop authorization and cancellation. Check that the read-only
  root example prints `0` when authorized.

## Outside this task

Command-file parsing and discovery, cwd/script-path resolution, definition IDs
and revisions, input-reference resolution, fresh-input prompts, project/layout
UI, reload behavior, and SQLite preference wiring belong to the
[configuration backend](command-configuration-feature.md)
and [frontend](command-configuration-frontend.md) plans.
Existing executable + argv, per-run cwd, shell execution, output
streaming, run listing, and Stop should continue working.
