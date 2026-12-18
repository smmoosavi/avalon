# Command files

<!-- Document the YAML contract for file authors. Update for changes to supported syntax, defaults, validation, or behavior. Omit internal preview formats. -->

V1 schema, strict parsing, startup discovery and path normalization are implemented.
Definition-based launches and explicit reload are available through the API.
The dashboard prompts for declared inputs on each launch. See the [boundary API](../src/shared/command-configuration/README.md).

Each project contains `commands.yaml`, named `*.commands.yaml` files, or both.
All are loaded from the project directory without recursive scanning.
Definitions describe commands; each manual launch creates a separate run.
Loading files or rendering layouts never starts commands.

## Minimal example

```yaml
version: 1
id: checks

commands:
  test:
    run:
      executable: pnpm
      args: [test]
```

## Fuller example

```yaml
version: 1
id: operations
title: Operations
cwd: ~/work/website

commands:
  login:
    title: Authenticate
    inputs:
      totp:
        label: Current authentication code
        secret: true
    env:
      APP_PROFILE: production
    run:
      executable: example-cli
      args: [login, --totp, { input: totp }]

  errors:
    run:
      shell: 'rg "error|fatal" logs/application.log | head -n 50'

  root-check:
    sudo: true
    run:
      executable: ./scripts/check-root-access

  polkit-check:
    root: true
    run:
      executable: id
      args: [-u]

  maintenance:
    run:
      script: scripts/maintenance.sh
      interpreter: /bin/sh

layout:
  type: stack
  id: root
  options:
    direction: horizontal
  items:
    - size: 2fr
      content:
        type: viewer
        id: login-panel
        kind: command
        options:
          commandId: login
    - size: 1fr
      content:
        type: viewer
        id: errors-panel
        kind: command
        options:
          commandId: errors
```

## Paths and identity

- File IDs are unique within a project. Command IDs are local mapping keys.
  Renaming a file does not change its embedded ID.
- File `cwd` defaults to its containing directory. Relative values resolve there;
  absolute paths and leading `~/` are supported.
- Command `cwd` defaults to file `cwd`; when supplied, it must be relative and
  resolves against file `cwd`. Parent segments are allowed; this is not a sandbox.
- `script` is a relative path resolved against the command file's directory,
  independently of `cwd`. The interpreter receives the resolved absolute script
  path followed by `args`.
- No general path interpolation or environment-variable expansion is performed.
- Bare executable/interpreter names use the target's merged `PATH` except
  [when running as root](#running-as-root). Relative
  paths containing `/` resolve against effective command `cwd`.

Loading normalizes paths without checking that launch targets exist. The backend
provides checks for a searchable working directory, a readable script file
when applicable, and an executable program or interpreter. These checks run on each
manual launch.

## Launch values

- Titles default to their IDs. Arguments default to `[]`.
- `executable` receives literal argv entries. No splitting, quoting removal,
  globbing, or variable expansion occurs.
- `shell` passes its text unchanged to non-login `/bin/sh -c`. Quotes, pipes,
  redirects, and expansion follow that shell's rules.
- `script` requires an explicit interpreter, such as `/bin/sh` or `/bin/bash`.
  It does not depend on the script's executable bit or shebang.
- `env` overrides inherited backend environment variables for that run. Literal
  values must be strings; quote YAML booleans and numbers. No removal or `.env`
  loading is provided.

Every declared input is a required string. The dashboard uses its `label`
and preserves leading zeroes. Set `secret: true` to mask the field (default
`false`). Cancel starts nothing. Inputs have no saved values or defaults.
After a failure or configuration change, click **Run** again and enter fresh
values.

An `{ input: name }` reference supplies one complete argument or environment
value. References must name declared inputs. No substitution inside strings is
supported. For shell commands, pass input through an environment variable:

```yaml
inputs:
  totp:
    label: Current authentication code
    secret: true
env:
  LOGIN_TOTP: { input: totp }
run:
  shell: 'example-cli login --totp "$LOGIN_TOTP"'
```

Supplied inputs are not saved and are redacted from command metadata and
application logs. Masking does not prevent OS argv inspection or a command
echoing its own inputs; terminal output is not automatically scrubbed.

## Sudo and execution

With `sudo: true`, Command Center runs `sudo -A true` before your command.
Authentication failure or cancellation prevents the command from starting.
After success, the command runs as the backend user in the same terminal
session. Only operations that the command itself invokes through sudo are
elevated. Omit the field or use `sudo: false` to skip preauthentication.

For example, the executable in the root check calls `sudo -n id -u` internally.
The `-n` flag makes sudo fail if the policy requires another password, so the
terminal never has to collect one. The old string value `askpass` is invalid.

Ubuntu with GNOME is the supported desktop for privileged commands. Start
the backend in your desktop session. Command Center respects `SUDO_ASKPASS`
and the `Path askpass` setting in `/etc/sudo.conf`. Otherwise it uses
`/usr/bin/zenity` for the native password dialog. Its window title includes
the command title, which defaults to the command ID. Zenity requires an executable
temporary directory. If Zenity is unavailable, sudo can still use cached
credentials or passwordless access.

To select a helper explicitly, set `SUDO_ASKPASS` to its absolute path before
starting the backend. Command-level `env` applies only after authentication
and cannot override `SUDO_ASKPASS`.

Ordinary sudo calls in scripts can then use cached credentials, subject to local
sudo policy and expiry. This does not elevate the entire command or renew the
cache during execution.

## Running as root

Use `root: true` to run the entire command as root on Linux. In the example
above, `polkit-check` prints `0` on success. Command Center launches
`/usr/bin/pkexec --disable-internal-agent` with the resolved program and
literal arguments. Polkit handles authorization through the desktop session.
If authentication is required and no agent is available, the operation fails
without a password prompt in the terminal.

Both flags default to false. Enabling both is invalid. Only command definitions
can set these flags. Bare program names for root commands use
`/usr/sbin:/usr/bin:/sbin:/bin`. Polkit resets the environment and normally
changes the working directory to root's home. Command-level `env` overrides
are rejected for root commands.

Use trusted, administrator-owned programs and fixed arguments. For shell and
script forms the whole shell or interpreter runs as root. Avoid secrets in
arguments, which may appear in system authorization dialogs or logs. Prefer
short operations because the backend may lack permission to stop an elevated
process.

## Run lifecycle

All launches are manual. Each launch creates a separate run; repeated launches
may overlap. There are no `trigger`, `concurrency`, or `lifetime` fields, and no
automatic retries.
Detaching a viewer or reloading definitions does not stop existing runs.
Existing runs remain available through the API if you remove their definitions.

## Layout

Layouts use `type`, `options`, and `items`. Stacks independently size
children; grids share explicit tracks and use one-based placements and spans.
Sizes accept nonnegative `px`/`%` and positive `fr`; gap defaults to 8 pixels and
spans default to 1. Tabs support horizontal and vertical orientation.

Set `height` on the root `layout` to size the dashboard body below its title.
The default is `0.75` (75% of the viewport height). A nonnegative number
specifies a multiple of the viewport height. For example, `.5` uses half a
screen, `1` uses one screen, and `2` uses two. Leave numbers unquoted.

Strings use the same units as stack and grid sizes. `480px` fixes the height in
pixels and `50%` uses half the viewport height. A root layout has one track,
so any positive `fr` weight fills one viewport. Nested nodes take their size
from their parent.

Only explicit layouts contribute dashboard items. A commands-only file generates
no layout. Its commands are available under **Commands** alongside those in layouts.
Multiple viewers can reference the same definition. V1 supports
command viewers and the built-in `withTitle` and `panel` wrappers.

Use one of these forms for a command viewer's `options`.

| Options | Target |
| --- | --- |
| `{ commandId: login }` | The layout's own file |
| `{ fileId: operations, commandId: login }` | Another file in the same project |
| `{ projectId: website, fileId: operations, commandId: login }` | A file in the named project |

This layout-only file can live in a separate project.

```yaml
version: 1
id: dashboard
layout:
  height: 2
  type: viewer
  id: login-panel
  kind: command
  options: { projectId: website, fileId: operations, commandId: login }
```

Lookup uses embedded IDs across the complete snapshot. A missing project, file,
or command leaves only that viewer unresolved. Adding the target and reloading
allows it to resolve. The target file supplies the command and its paths.

## File rules

Use one YAML document with `version: 1` and at least one command, one layout,
or both. An empty command map alone is invalid. IDs must match
`[a-z][a-z0-9_-]*`. Choose exactly one run form: shell, executable, or script.
Unknown fields, duplicate keys, custom tags, merge keys, malformed viewer
references, and undeclared input references are errors. Values must be JSON-compatible.
Launch strings and inputs cannot contain NUL characters.

The parser accepts YAML 1.2 core values and standard JSON-compatible tags (for
example `!!str`). Files are limited to 1 MiB of UTF-8, 64 field/index levels and
20,000 values. Bounded aliases are supported (100 expanded occurrences); cycles
are rejected. Lexer/CST limits also constrain parsing before value conversion.
Errors include filename, field path and source location where available.

Layout node IDs must be unique within the file; tab item IDs must be unique
within their group. Grid placements and positive spans must fit declared tracks.

Dependencies, readiness, restarts, retry policies, scheduling, secret storage,
and a template language are outside v1.
