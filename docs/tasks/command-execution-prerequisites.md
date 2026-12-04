# Command execution prerequisites

Status: not implemented. Complete these before integrating command files with
execution. Schema/parser work can proceed independently.

Related: [implementation proposal](../command-configuration-proposal.md).

## 1. Environment overrides

Command files need per-command settings such as application profiles and custom
`PATH`. The current start API has no `env` field, so these cannot reach the
launched process yet.

- [ ] Add optional string-to-string `env` overrides to the command start API
  and process launcher; merge over the inherited backend environment.
- [ ] Resolve bare executable names using the resulting `PATH`. Preserve
  existing `cwd`, literal argv, shell, and PTY behavior.
- [ ] Verify inheritance, overrides, and executable lookup through a custom
  `PATH`. Omitted `env` must preserve current behavior.

No variable removal, interpolation, or `.env` loading is needed.

## 2. Private launch data and public metadata

Fresh inputs such as TOTP codes must reach argv or environment without becoming
saved command details. The current manager retains raw argv and returns it in
command listings; masking a future input prompt would not prevent that exposure.

- [ ] Separate actual spawn argv/environment from retained public run metadata.
- [ ] Allow the caller to identify input-derived argv and environment entries
  for redaction, without requiring YAML or input prompts yet.
- [ ] Redact these entries from metadata and application logs regardless of
  whether the future input field is masked. Do not retain supplied input values
  in history or persistence.
- [ ] Verify the child receives the original values while command listing and
  logs do not expose them.

OS process inspection and command-generated terminal output are not scrubbed.

## 3. Safe validation and launch errors

Runtime inputs can contain invalid process values. Spawn errors may include
rejected values, so redacting normal metadata alone is insufficient. Validate
before launch and keep failure reporting free of supplied inputs.

- [ ] Reject NUL in launch strings and environment values before spawning.
  Validate environment names.
- [ ] Return useful launch errors without supplied values or raw spawn causes;
  apply the same rule to application logging.
- [ ] Verify invalid values, missing executables, and invalid working directories
  produce safe errors and leave no launched target behind.

## 4. Sudo preparation in one PTY

Scripts may call ordinary sudo internally. Preauthentication lets those calls
use cached credentials, but sudo commonly scopes its cache to a terminal/session.
A separate authentication run would not reliably prepare the target's session.

- [ ] Add optional `sudo: askpass` launch support. Run `sudo -A true` first,
  then execute the target only on success, in the same PTY/session with its
  session leader preserved.
- [ ] Pass target argv literally; never insert it into generated shell source.
- [ ] Use the backend environment for authentication. Apply command overrides
  and supplied values only to the target afterward. Reject command overrides
  of `SUDO_ASKPASS`.
- [ ] Ensure authentication failure, cancellation, Stop, and backend shutdown
  prevent a pending target from starting and clean up owned processes.
- [ ] Verify the shared PTY/session, literal arguments, environment separation,
  and failure/cleanup behavior with controlled test processes.

This authenticates for later sudo calls; it does not elevate the entire target,
renew credentials, or add retry behavior.

## 5. Native askpass integration

The current runner provides output viewing without a password-entry UI. A native
askpass helper supplies that interaction, but it needs a working desktop session.
Process tests alone cannot establish that real GUI authentication works.

- [ ] Use inherited `SUDO_ASKPASS` or sudo's system-configured helper. Do not
  require a new application configuration field.
- [ ] Document helper setup and the graphical-session requirement on the backend
  machine. If authentication needs an unavailable helper, fail clearly.
- [ ] On the target system, manually verify real GUI authentication, cancellation,
  and cached authentication for a subsequent ordinary sudo call in the same
  session. Record local sudo-policy limitations and any unverified cases.

Keep real password/GUI checks separate from automated process tests.

## Outside this task

Command-file parsing and discovery, cwd/script-path resolution, definition IDs
and revisions, input-reference resolution, fresh-input prompts, project/layout
UI, reload behavior, and SQLite preference wiring belong to the configuration
feature. Existing executable + argv, per-run cwd, shell execution, output
streaming, run listing, and Stop should continue working.
