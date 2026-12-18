# Configuration reference

<!-- Specify Avalon's user-facing TOML fields, defaults, resolution and runtime behavior. Update when the accepted format or behavior changes. -->

For a guided example, [build a development workspace](tutorial.md). For a
specific setting, jump to its section.

- [Discovery](#configuration-discovery) · [Application configuration](#application-configuration)
- [Command file](#command-file) · [Command](#command) · [Run](#run) · [Environment](#environment) · [Inputs](#inputs)
- [Privileged execution](#privileged-execution) · [Path resolution](#path-resolution)
- [Layout](#layout) · [Viewer](#viewer) · [Stack](#stack) · [Grid](#grid) · [Tabs](#tabs) · [Wrappers](#wrappers) · [Fragments](#layout-fragments)
- [Validation and limits](#validation-and-limits) · [Reload and execution](#configuration-reload-and-execution-semantics)
- [Appendix — TOML syntax](#appendix--toml-syntax)

## Configuration discovery

Avalon selects one directory in this order.

1. `avalon --config-dir ~/my-avalon` selects an existing directory. Relative
   paths start at the directory where you launch Avalon.
2. An absolute `XDG_CONFIG_HOME` selects `$XDG_CONFIG_HOME/avalon`.
3. Otherwise Avalon uses `~/.config/avalon`.

A missing default directory gives an empty dashboard. Directories are never merged.

```text
~/.config/avalon/
  config.toml                 # Optional
  projects/
    website/
      commands.toml
      dashboard.commands.toml
      scripts/
        check.sh
```

Each immediate directory under `projects/` supplies a project ID. Avalon
orders projects by ID and loads `commands.toml` and `*.commands.toml` in
filename order directly inside each project. Both forms can coexist. It
skips nested files and YAML files. No local project registration is needed.

## Application configuration

```toml
version = 1

[projects.backend]
path = "~/work/backend/avalon"
```

| Field | Type | Required or default | Meaning |
| --- | --- | --- | --- |
| `version` | integer | Required | `1` |
| `projects` | Table keyed by project ID | Empty | External project directories |
| `projects.<id>.path` | Nonempty string | Required per project | Directory containing command files, with the same discovery rules as a local project |

Use `config.toml` in the configuration directory to register external projects.

External and local projects share one ID namespace. Duplicate IDs fail loading.
See [path resolution](#path-resolution) for relative paths.

## Command file

```toml
version = 1
id = "tools"
title = "Local tools"

[commands.where]
run.shell = "pwd"

[layout.root]
id = "location"
type = "viewer"
kind = "command"
options.commandId = "where"
```

| Field | Type | Required or default | Meaning |
| --- | --- | --- | --- |
| `version` | integer | Required | `1` |
| `id` | ID | Required | Unique within the project. Renaming the file preserves its ID. |
| `title` | string | File ID | Dashboard layout heading |
| `cwd` | Nonempty string | File directory | Base working directory for commands |
| `commands` | Table keyed by command ID | Empty | [Commands](#command) local to this file |
| `layout` | [Layout](#layout) | Absent | Dashboard content |

Provide at least one command or a layout. Commands without a layout appear
in **Commands**. A layout-only file can display commands from other files.

## Command

```toml
version = 1
id = "checks"

[commands.errors]
run.shell = 'grep ERROR app.log | head -n 10'

[commands.list]
run.executable = "ls"
run.args = ["-l", "build"]

[commands.check]
run.script = "scripts/check.sh"
run.interpreter = "/bin/sh"
run.args = ["demo"]
```

| Field | Type | Required or default | Meaning |
| --- | --- | --- | --- |
| `title` | string | Command ID | Display name |
| `cwd` | Nonempty string | File `cwd` | [Working directory](#working-directory) for this command |
| `run` | [Run](#run) | Required | One execution form |
| `inputs` | Table keyed by input ID | Empty | [Prompts](#inputs) for each launch |
| `env` | Table keyed by variable name | Inherited environment | [Per-run overrides](#environment) |
| `sudo` | boolean | `false` | [Preauthenticate sudo](#privileged-execution) |
| `root` | boolean | `false` | [Run the whole command as root](#privileged-execution) |

Define a command under `[commands.<id>]`. Command IDs are unique within the file.

## Run

| Form | Required fields | Optional fields | Behavior |
| --- | --- | --- | --- |
| Shell | `run.shell` (string) | None | Passes the text to a non-login `/bin/sh -c`. Shell quoting, pipes, redirects and expansion apply. |
| Executable | `run.executable` (string) | `run.args` | Launches a program directly. Each argument is literal, without splitting, globbing or expansion. |
| Script | `run.script` (relative path), `run.interpreter` (string) | `run.args` | Passes the absolute script path to the interpreter before the arguments. The script needs no executable bit or shebang. |

Choose exactly one form. Program, interpreter, script and shell strings must
be nonempty.

`run.args` is an ordered array of strings and [input references](#inputs).
It defaults to `[]`.

## Environment

```toml
version = 1
id = "environment"

[commands.profile]
env.PROFILE = "staging"
run.shell = 'echo "Using $PROFILE"'
```

| Field | Type | Required or default | Meaning |
| --- | --- | --- | --- |
| `env.<name>` | String or [input reference](#inputs) | Optional | Set or replace a variable in the inherited environment |

Environment names match `[A-Za-z_][A-Za-z0-9_]*`. Avalon does not load
`.env` files or unset inherited variables. Command overrides of `SUDO_ASKPASS`
are forbidden. Root commands cannot override the environment.

## Inputs

```toml
version = 1
id = "prompts"

[commands.login-with-otp]
# Prompt for a one-time password and mask it as the user types.
inputs.otp = { label = "One-time password", secret = true }
# Pass the entered value to the command as an environment variable.
env.LOGIN_OTP = { input = "otp" }
run.executable = "some-command"
run.args = ["login"]

[commands.login-with-account]
inputs.account = { label = "Account name" }
run.executable = "some-command"
run.args = ["login", { input = "account" }]
```

### Define an input

| Field | Type | Required or default | Meaning |
| --- | --- | --- | --- |
| `inputs.<id>.label` | Nonempty string | Required | Prompt text |
| `inputs.<id>.secret` | boolean | `false` | Mask the field while typing |

Each launch requires a fresh string for every declared input. Avalon preserves
leading zeroes. Inputs have no defaults or saved values. Cancelling the prompt
prevents the launch.

### Use an input

| Field | Example | Meaning |
| --- | --- | --- |
| `env.<name>` | `env.LOGIN_OTP = { input = "otp" }` | Set the environment variable to the entered value. |
| `run.args` | `run.args = ["login", { input = "account" }]` | Pass the entered value as one argument. |

An input reference, `{ input = "<id>" }`, must name an input declared on the
same command. It supplies one entire environment value or argument, even
when the value contains spaces. References cannot be embedded inside strings.

Avalon redacts input values from command metadata and application logs.
Masking cannot hide arguments from OS inspection or scrub terminal output.
Avoid printing secrets or putting them in arguments.

## Privileged execution

```toml
version = 1
id = "identity"

[commands.sudo-check]
sudo = true
run.executable = "sudo"
run.args = ["-n", "id", "-u"]

[commands.root-check]
root = true
run.executable = "/usr/bin/id"
run.args = ["-u"]
```

| Setting | Authentication | What runs as root |
| --- | --- | --- |
| Both flags omitted or false | None requested by Avalon | No elevation |
| `sudo = true` | Avalon runs `sudo -A true` first | Only operations the command itself invokes through sudo |
| `root = true` | Polkit authorizes `/usr/bin/pkexec --disable-internal-agent` | The entire program, shell or interpreter |

Both checks print `0` on success. Enabling both flags on one command is invalid.
Privileged execution is supported on Ubuntu with GNOME and requires Avalon
to run in the desktop session. Failed or cancelled authentication prevents launch.

### Sudo preauthentication

After authentication, the command runs as the Avalon user in the same terminal
session. Cached credentials depend on sudo policy and expiry. Avalon does
not renew them during execution. Use `sudo -n` inside a command to fail if
a further password would be needed.

Avalon respects `SUDO_ASKPASS` and the `Path askpass` setting in `/etc/sudo.conf`.
To choose a helper, set `SUDO_ASKPASS` to its absolute path before starting
Avalon. Otherwise, when no helper is configured, Avalon uses `/usr/bin/zenity`
with the command title. Zenity needs an executable temporary directory.
Cached credentials or passwordless sudo can still work without Zenity.

### Running as root

Polkit uses the desktop authentication agent. Without an agent, an operation
that needs authentication fails without a terminal prompt. Bare names use
`/usr/sbin:/usr/bin:/sbin:/bin`. Polkit resets the environment and normally
changes the working directory to root's home.

Use trusted, administrator-owned programs with fixed arguments. Arguments
can appear in authorization dialogs or logs. Prefer short operations because
Avalon may lack permission to stop an elevated process.

## Path resolution

### Paths in `config.toml`

Avalon resolves a relative `projects.<id>.path` from the directory containing
`config.toml`. You can also use an absolute path or a path starting with `~/`.
The project directory must exist when Avalon loads the configuration.

### Paths in `commands.toml` and `*.commands.toml`

```text
/home/alice/
  .config/avalon/projects/website/
    commands.toml
    scripts/
      deploy.sh
  work/website/
    backend/
      config.json
```

```toml
version = 1
id = "website"
cwd = "~/work/website"

[commands.deploy]
cwd = "backend"
run.script = "scripts/deploy.sh"
run.interpreter = "/bin/sh"
run.args = ["config.json"]
```

| Resource | Resolved value |
| --- | --- |
| File working directory | `/home/alice/work/website` |
| Command working directory | `/home/alice/work/website/backend` |
| Script | `/home/alice/.config/avalon/projects/website/scripts/deploy.sh` |
| Interpreter | `/bin/sh` |
| First script argument (`$1`) | `config.json` (unchanged) |

`run.script` must be relative to the directory containing the command file.
Changing `cwd` never changes the script location. If the script runs
`cat "$1"` from its initial working directory, it reads
`/home/alice/work/website/backend/config.json`.

#### Working directory

File and command `cwd` accept relative paths, absolute paths and paths
starting with `~/`. Only relative paths use the base directory.

| Setting | Base for a relative path | If omitted |
| --- | --- | --- |
| File `cwd` | Command file directory | Command file directory |
| Command `cwd` | File `cwd` | Inherits file `cwd` |

With file `cwd = "~/work/website"`, command `cwd = "backend"` selects
`~/work/website/backend`. A command `cwd` of `"~/staging"` or
`"/srv/website"` overrides the file's working directory.

#### Executables, interpreters and arguments

| Form of `run.executable` or `run.interpreter` | Example | Resolution |
| --- | --- | --- |
| Absolute path | `/bin/sh` | Used as written |
| Relative path containing `/` | `./check` | Relative to the command's working directory |
| Bare name | `check` | Searched on the merged `PATH` |

[Running as root](#running-as-root) changes the search path and can change
the working directory.

Avalon passes each `run.args` value unchanged after resolving input references.
The receiving program decides whether an argument is a path and how to
resolve it.

Avalon allows parent segments (`..`) and does no general variable expansion
in path fields. At launch it checks for a searchable working directory,
a readable script when applicable and an executable program or interpreter.

## Layout

```toml
version = 1
id = "workspace"

[commands.clock]
run.executable = "date"

[layout]
height = "320px"

[layout.root]
id = "time"
type = "viewer"
kind = "command"
options.commandId = "clock"
```

| Field | Type | Required or default | Meaning |
| --- | --- | --- | --- |
| `root` | Node or fragment reference | Required | Top-level content |
| `height` | Number or size | `0.75` | Height below the layout title |
| `fragments` | Table keyed by node ID | Empty | [Named nodes](#layout-fragments) local to this layout |

An inline root uses `[layout.root]`. A [fragment root](#layout-fragments)
uses `root = { ref = "<name>" }` under `[layout]`. In both forms, `height`
and `fragments` belong directly to `layout`.

### Layout nodes

| Field | Type | Required or default | Meaning |
| --- | --- | --- | --- |
| `type` | string | Required | `"viewer"`, `"stack"`, `"grid"` or `"tabs"` |
| `id` | ID | Required on inline nodes | Unique within the file. Omit on named fragments. |
| `options` | Table | Required | Fields specific to the node type |
| `wrap` | Array of [wrappers](#wrappers) | Empty | Decorations applied to the node |
| `items` | Array of items | Required for containers | Child placements. Viewers have no items. |

A [viewer](#viewer) displays a command. A [stack](#stack), [grid](#grid)
or [tab group](#tabs) arranges child nodes. Each item requires `content`,
either an inline node with its own `id` or exactly `{ ref = "<name>" }`.
Placement fields belong on the item alongside `content`.

### Sizes and units

- Size strings accept nonnegative pixels (`"240px"`) and percentages
  (`"50%"`), or positive shares of remaining space (`"2fr"`).
- A numeric `layout.height` is a nonnegative multiple of the viewport height.
  `0.5` uses half a screen, `1` a full screen and `2` two screens.
- A root size string can specify fixed pixels or a percentage of the viewport.
  Any positive `fr` fills one viewport because there is one root track.
  Nested nodes get their size from their parent.

## Viewer

```toml
version = 1
id = "monitor"

[layout.root]
id = "build-output"
type = "viewer"
kind = "command"
options = { projectId = "website", fileId = "checks", commandId = "build" }
```

| Field | Type | Required or default |
| --- | --- | --- |
| `type` | `"viewer"` | Required |
| `kind` | `"command"` | Required |
| `options.commandId` | ID | Required |
| `options.fileId` | ID | Current file. Required with `projectId`. |
| `options.projectId` | ID | Current project |

| Target | Viewer options |
| --- | --- |
| Same file | `{ commandId = "build" }` |
| Another file in the project | `{ fileId = "checks", commandId = "build" }` |
| Another project | `{ projectId = "website", fileId = "checks", commandId = "build" }` |

Viewer targets use embedded IDs. The target file supplies all command settings
and paths. Malformed options fail validation. A missing target affects only
that viewer. Avalon resolves targets again after each successful reload.

## Stack

```toml
version = 1
id = "split"

[commands.clock]
run.executable = "date"

[commands.directory]
run.shell = "pwd"

[layout.root]
id = "workspace"
type = "stack"
options.direction = "horizontal"
items = [
  {
    size = "1fr",
    content = { id = "time", type = "viewer", kind = "command", options.commandId = "clock" },
  },
  {
    size = "2fr",
    content = { id = "path", type = "viewer", kind = "command", options.commandId = "directory" },
  },
]
```

| Field | Type | Required or default |
| --- | --- | --- |
| `options.direction` | `"horizontal"` or `"vertical"` | Required |
| `options.gap` | Nonnegative number of pixels | `8` |
| `items[].size` | [Size string](#sizes-and-units) | Required |
| `items[].content` | Node or fragment reference | Required |

A stack divides the remaining space along its axis in proportion to the
`fr` weights. A `2fr` item gets twice as much space as a `1fr` item.

## Grid

```toml
version = 1
id = "status"

[commands.clock]
run.executable = "date"

[layout.root]
id = "workspace"
type = "grid"
options.columns = ["1fr", "1fr"]
options.rows = ["240px"]
items = [
  { column = 1, row = 1, columnSpan = 2, content = { ref = "time" } },
]

[layout.fragments.time]
type = "viewer"
kind = "command"
options.commandId = "clock"
```

| Field | Type | Required or default |
| --- | --- | --- |
| `options.columns`, `options.rows` | Nonempty arrays of [size strings](#sizes-and-units) | Both required |
| `options.gap` | Nonnegative number of pixels | `8` |
| `items[].column`, `items[].row` | Positive integers starting at 1 | Both required |
| `items[].columnSpan`, `items[].rowSpan` | Positive integers | `1` each |
| `items[].content` | Node or fragment reference | Required |

Grid coordinates start at 1. Each span counts tracks from the starting
coordinate, including that track. The entire item must fit within the
declared rows and columns.

## Tabs

```toml
version = 1
id = "tools"

[commands.clock]
run.executable = "date"

[commands.directory]
run.shell = "pwd"

[layout.root]
id = "workspace"
type = "tabs"
options = { label = "Tools", orientation = "horizontal" }
items = [
  {
    id = "clock", label = "Time",
    content = { id = "time", type = "viewer", kind = "command", options.commandId = "clock" },
  },
  {
    id = "directory", label = "Path",
    content = { id = "path", type = "viewer", kind = "command", options.commandId = "directory" },
  },
]
```

| Field | Type | Required or default |
| --- | --- | --- |
| `options.label` | String naming the tab group | Required |
| `options.orientation` | `"horizontal"` or `"vertical"` | Required |
| `items[].id` | ID unique within this tab group | Required |
| `items[].label` | Visible tab text | Required |
| `items[].content` | Node or fragment reference | Required |

Each tab displays one child. Tab IDs must be unique within the group.

## Wrappers

```toml
version = 1
id = "local-time"

[commands.clock]
run.executable = "date"

[layout.root]
id = "time"
type = "viewer"
kind = "command"
options.commandId = "clock"
wrap = [
  { type = "panel" },
  { type = "withTitle", options.title = "Local time" },
]
```

| Required `type` | Options | Effect |
| --- | --- | --- |
| `"panel"` | None | Surround the node with a panel |
| `"withTitle"` | `options.title` (required string) | Add a heading |

The `wrap` array belongs to the node it decorates. Wrappers nest in
declaration order, with the first entry outermost.

## Layout fragments

```toml
version = 1
id = "system"

[commands.clock]
run.executable = "date"

[layout]
root = { ref = "main" }

[layout.fragments.main]
type = "stack"
options.direction = "horizontal"
items = [
  { size = "1fr", content = { ref = "time" } },
]

[layout.fragments.time]
type = "viewer"
kind = "command"
options.commandId = "clock"
```

| Field | Example | Meaning |
| --- | --- | --- |
| `layout.fragments.<name>` | `[layout.fragments.time]` | Defines a node whose ID is the fragment name. |
| `layout.root` | `root = { ref = "main" }` | Selects a fragment as the root node. |
| `items[].content` | `content = { ref = "time" }` | Places a fragment inside a stack, grid or tab group. |

### Fragment resolution rules

- A fragment defines a viewer, stack, grid or tab group. Its name supplies
  the node ID. An explicit `id` on a fragment is invalid.
- A reference contains only `ref`. It resolves within the same layout,
  regardless of declaration order. Fragments can reference other fragments.
- Each fragment may appear at most once in the tree reachable from
  `layout.root`. [Alternative arrangements](tutorial.md#try-two-arrangements)
  can share fragments when only one arrangement is active.
- Multiple viewers may display the same command if their node IDs differ.
- Unused declarations still reserve IDs and undergo validation. A missing
  fragment or a cycle anywhere in the layout fails validation. A missing
  command affects only its viewer.

## Validation and limits

### Identifier rules

IDs match `[a-z][a-z0-9_-]*`. Each ID starts with a lowercase ASCII letter.

| ID | Unique within |
| --- | --- |
| Project | The configuration, including local and external projects |
| File | Its project |
| Command | Its file |
| Input | Its command |
| Inline node or fragment | One shared namespace per file |
| Tab item | Its tab group |

### Validation rules

- A command file requires `version = 1`, an `id` and at least one command or
  a layout. Every layout requires `root`.
- Each command requires exactly one [run form](#run).
- Unknown fields, duplicate keys, invalid table redefinitions, malformed
  viewer references and undeclared input references are errors.
- Avalon rejects native TOML dates and times, `inf` and `nan`. Launch
  strings and input values cannot contain NUL characters.

### Resource limits

| Limit | Maximum |
| --- | --- |
| Application or command file size | 1 MiB of UTF-8 per file |
| Nesting depth | 64 field or array index levels |
| Value count | 20,000 |

The size limit applies before parsing. The depth and value limits apply
to the parsed document and independently to the expanded layout, including
default values.

### Diagnostics

Diagnostics include a filename and message. Schema and reference errors can
identify a field such as `layout.root.items[0].content.ref`. A repeated fragment
also identifies the first use. Syntax errors may give only the parser message
and filename. Line and column numbers are unavailable.

## Configuration reload and execution semantics

| Event | Effect |
| --- | --- |
| Startup or reload | Avalon reads configuration files without starting commands. |
| Successful reload | Future launches use the new configuration. Existing runs continue unchanged. |
| Failed reload | Avalon reports diagnostics and retains the last valid configuration. |
| Script edit | The interpreter reads the script from disk at launch. Changes to its contents take effect without a TOML reload. |
| Repeated launch | Each launch creates a separate run. Runs of the same command can overlap. |
| Definition removed | Existing runs continue and their retained output remains available. |

Avalon keeps runs and output in memory until it stops. Each launch requires
fresh values for declared [inputs](#inputs).

## Appendix — TOML syntax

Avalon reads [TOML 1.1](https://toml.io/en/v1.1.0). The field `version = 1`
selects Avalon's configuration schema. Each example below is a complete
command file.

### Choosing quotes

Use single quotes around a shell command that contains double quotes or
backslashes. TOML passes the contents of a **literal string** through unchanged.

```toml
version = 1
id = "messages"

[commands.greet]
title = "Greet \"demo\""
run.shell = 'echo "Hello, $USER"'
```

The title appears as **Greet "demo"**. Double quotes start a **basic string**,
where `\"` inserts a quote, `\\` inserts a backslash and `\n` inserts a newline.
You could also write the same title as `title = 'Greet "demo"'`. For text with
an apostrophe, use double quotes, as in `title = "Developer's tools"`.

### Multiline commands

Use triple single quotes for shell scripts. This lets you mix single and
double quotes and keep backslashes intended for programs such as `printf`.

```toml
version = 1
id = "scripts"

[commands.status]
run.shell = '''
printf 'Directory: %s\n' "$PWD"
printf 'User: %s\n' "$USER"
'''
```

Triple double quotes also accept multiple lines and process escapes. Use a
backslash at the end of a line to continue a long string without inserting
a newline or the indentation on the next line.

```toml
version = 1
id = "reports"

[commands.report]
run.executable = "echo"
run.args = ["""
Report for \
    the development team"""]
```

This passes one argument, `Report for the development team`. Both multiline
forms drop the first newline immediately after the opening quotes. Otherwise
indentation is preserved, and putting the closing quotes on their own line
adds a final newline to the value.

### Shell expansion and literal arguments

```toml
version = 1
id = "quoting"

[commands.literal]
run.executable = "printf"
run.args = ['%s\n', "$HOME"]

[commands.expanded]
run.shell = '''
printf '%s\n' "$HOME"
'''
```

**literal** prints `$HOME`. **expanded** prints the home directory because
`/bin/sh` expands the variable. The TOML quotes delimit a string in both
examples. Only `run.shell` asks a shell to interpret that string.

### Arrays, tables and types

```toml
version = 1
id = "example"

[commands.report]
inputs.name = { label = "Report name" }
env.PORT = "4100"
run.executable = "printf"
run.args = [
  '%s\n', # Format string
  "Report",
  { input = "name" },
]

[commands.version]
run = { executable = "bun", args = ["--version"] }
```

- A table header such as `[commands.report]` sets the scope until the next
  header. Put file fields first. Blank lines and indentation don't reset scope.
- Dotted keys like `run.executable` and `run.args` build one nested table.
  An inline table like `run = { ... }` defines the whole table at once.
  You cannot extend it later, redefine a key or reopen the same table header.
- Arrays and inline tables may span lines and end with a trailing comma.
  `#` starts a comment outside strings. Each argument occupies one array slot.
- Quote string values, including numeric arguments, ports and dates. Use
  native booleans for flags (`secret = true`) and numbers for counts and
  positions (`row = 1`). Omit absent fields. TOML has no null value.
