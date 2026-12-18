# TOML configuration for Avalon

<!-- Record the proposed format, YAML trade-offs, parser policy and migration choices. Update when those decisions or their rationale change. -->

Adopt [TOML 1.1](https://toml.io/en/v1.1.0) for application and command
files using [Bun's native TOML parser](https://bun.com/docs/runtime/toml).
Keep the existing version 1 command model, path rules and execution behavior.
[Layout fragments](layout-fragments-proposal.md) complement this change by
letting authors give deeply nested panels their own sections.

The [implementation plan](tasks/layout-fragments-and-toml.md) introduces
fragments before switching the loader to TOML. Both formats use the same
fragment resolution rules during development.

## Why change formats

Commands frequently contain quotes, colons, comment characters and values
that look like numbers. TOML requires delimiters around every string. Authors
type a few more quotes but can apply the same rule to a port, a flag, an OTP
and an HTTP header. Dotted keys keep short command definitions compact.

YAML remains a strong choice for deeply nested trees and literal scripts.
Its block strings already solve most conflicts with shell syntax. The case
for migrating rests on consistent string and array syntax across the entire
file, native parser support and a readable way to compose large layouts.
The costs are converting existing files, losing YAML aliases and accepting
less precise source locations.

| Concern | YAML 1.2 as used by Avalon | TOML 1.1 |
| --- | --- | --- |
| Simple values | Plain words often need no quotes. Some become numbers, booleans or null. | Strings always use quotes. Dates and times also have native types. |
| Shell scripts | Literal blocks remove structural indentation and offer newline controls. | Multiline literals preserve indentation and backslashes. |
| Collections | Block and flow forms support deeply nested data. | Arrays, dotted keys and multiline inline tables work well for named sections. |
| Whitespace | Indentation defines block structure. | Table headers and delimiters define structure. |
| Repetition | Bounded anchors and aliases. Avalon rejects merge keys. | No aliases. Single-use fragments organize layouts but cannot share arbitrary values. |
| Diagnostics | YAML source ranges support field-level locations. | Native parsing returns values. Syntax errors may lack source locations. |

## The same command in both formats

The login command accepts a fresh code on every run. The shell reads it from
the environment. The example uses a header containing a colon and a space.

```yaml
version: 1
id: tools
commands:
  login:
    inputs:
      otp: { label: One-time password, secret: true }
    env:
      LOGIN_OTP: { input: otp }
      PORT: "4100"
    run:
      shell: |-
        echo "Status: signing in"
        example-cli login --header "X-Port: $PORT" --otp "$LOGIN_OTP"
```

```toml
version = 1
id = "tools"

[commands.login]
inputs.otp = { label = "One-time password", secret = true }
env.LOGIN_OTP = { input = "otp" }
env.PORT = "4100"
run.shell = '''
echo "Status: signing in"
example-cli login --header "X-Port: $PORT" --otp "$LOGIN_OTP"'''
```

The closing delimiter follows the last command to match YAML's stripped
final newline. Masking a prompt does not hide arguments from process
inspection. Prefer a tool that reads the code directly from the environment
when available.

## Strings and shell syntax

### When punctuation changes a value

The middle column describes an **unquoted YAML value** in block context.
The last column shows how to write the intended string in TOML. Quoting the
entire YAML value also works in these examples.

| Intended text | YAML interpretation or risk | TOML string |
| --- | --- | --- |
| `localhost:4100` | Plain string. The colon has no following space. | `"localhost:4100"` |
| `Status: ready` | Colon followed by a space introduces a mapping separator. | `"Status: ready"` |
| `-v`, `--verbose` | Ordinary strings. | `"-v"`, `"--verbose"` |
| `- example` | Leading dash and space introduce a sequence item. | `"- example"` |
| `-10`, `00123` | Numeric values. Leading zeroes can be lost. | `"-10"`, `"00123"` |
| `hello #world` | Space followed by a hash starts a comment. | `"hello #world"` |
| `true`, `null`, `~` | Boolean or null. | `"true"`, `"null"`, `"~"` |
| `*.log`, `&job`, `!run` | Alias, anchor or tag syntax. | `"*.log"`, `"&job"`, `"!run"` |
| `@latest` | Reserved leading indicator. | `"@latest"` |
| `[INFO]`, `{name}` | Flow collection syntax. | `"[INFO]"`, `"{name}"` |
| Empty string | An omitted mapping value becomes null. | `""` |

Shell quotes embedded in a YAML plain string do not protect the outer
value. For example, `shell: echo "Status: ready"` can fail to parse and
`shell: echo "hello #world"` can lose the end of the command. Quote the
whole value in YAML or use a literal block.

### Choosing a string delimiter

| Intent | YAML | TOML |
| --- | --- | --- |
| Keep shell double quotes | `'echo "$HOME"'` | `'echo "$HOME"'` |
| Include an apostrophe | `'Developer''s tools'` | `"Developer's tools"` |
| Preserve backslashes | `'grep -E "[0-9]+\.[0-9]+"'` | `'grep -E "[0-9]+\.[0-9]+"'` |
| Include a newline escape | `"one\ntwo"` | `"one\ntwo"` |

Single-quoted TOML strings are literal. A single quote ends the string.
Use double quotes for a simple apostrophe or triple single quotes for a
script mixing both quote styles. Double-quoted strings in both formats
interpret escapes, so a shell backslash may need doubling. TOML's triple
double quotes also process escapes.

YAML `|` keeps line breaks, `|-` strips final newlines and `|+` keeps
trailing blank lines. Folded `>` joins ordinary lines with spaces and can
change shell behavior. TOML trims the first newline immediately after a
multiline opening delimiter and retains subsequent whitespace. This matters
for heredocs, where the terminator normally begins in column one.

```toml
[commands.message]
run.shell = '''
cat <<'EOF_MESSAGE'
Status: ready
# This line is data.
$HOME
EOF_MESSAGE
'''
```

Neither format expands shell variables. Avalon passes `run.shell` to
`/bin/sh -c`. With `run.executable = "echo"` and `run.args = ["$HOME"]`,
the program receives the literal text `$HOME`. With `run.shell = 'echo "$HOME"'`,
the shell expands it. For Bash-specific syntax or scripts containing the
literal delimiter `'''`, use a separate script with `run.interpreter = "bash"`.

## Arrays, objects and layouts

YAML allows both flow and block arrays. Quote a comma inside a flow array
to keep it in one argument. The two commands below pass identical arguments.

```yaml
version: 1
id: examples
commands:
  short:
    run:
      executable: echo
      args: [--label, "a,b", "-10", ""]
  long:
    run:
      executable: echo
      args:
        - --label
        - a,b
        - "-10"
        - ""
```

TOML arrays can span lines, include comments and end with a trailing comma.
An input reference is a table occupying one argument position.

```toml
version = 1
id = "examples"

[commands.short]
run.executable = "echo"
run.args = ["--label", "a,b", "-10", ""]

[commands.greet]
inputs.name = { label = "Name" }
run.executable = "echo"
run.args = [
  "Hello",
  { input = "name" },
]
```

Prefer a table per command, dotted keys for small groups of properties
and inline tables for references. TOML 1.1 permits multiline inline tables
and trailing commas inside them. A grid can keep all placement information
next to each reference. This excerpt assumes the named fragments exist.

```toml
[layout]
id = "workspace"
type = "grid"
options = {
  columns = ["1fr", "1fr"],
  rows = ["2fr", "1fr"],
  gap = 8,
}
items = [
  { column = 1, row = 1, content = { ref = "api" } },
  { column = 2, row = 1, content = { ref = "web" } },
  {
    column = 1,
    row = 2,
    columnSpan = 2,
    content = { ref = "tests" },
  },
]
```

TOML table scope is a trade-off. Put root fields before the first table.
After `[commands.api.run]`, a following `sudo = true` belongs to `run` and
would fail validation. Keeping `run.executable` under `[commands.api]`
avoids that mistake. An inline table is complete when closed. For example,
after `options = { direction = "horizontal" }`, adding `options.gap = 8`
is invalid. Put both fields inside the table or use dotted keys for both.

## Discovery and format switch

| Current name | Proposed name |
| --- | --- |
| `config.yaml` | `config.toml` |
| `commands.yaml` | `commands.toml` |
| `<name>.commands.yaml` | `<name>.commands.toml` |

Keep the default configuration directory, `--config-dir`, external project
paths, non-recursive discovery, file ordering and embedded IDs. A local
project still needs no application configuration. An external project can
be registered in `config.toml` as follows.

```toml
version = 1

[projects.website]
path = "~/work/website/avalon"
```

Avalon has no deployed installations. Switch directly to TOML-only discovery.
YAML files fall outside the discovery patterns. There is no legacy detection,
fallback parser, runtime migration or conversion tool.

Convert the repository fixtures and documentation examples. Preserve IDs,
command order, argument boundaries, literal string values and script paths.
Expand any YAML aliases and write fractional values with a leading zero
(for example, `height = 0.5`). Use fragments to illustrate larger layouts.
Inline layouts remain valid.

## Native parsing and diagnostics

Use `Bun.TOML.parse(text)` on Bun 1.4.4 or newer. Keep configuration loading
explicit so editing a file and clicking **Reload** reads its current contents.

1. Enforce the existing 1 MiB UTF-8 limit before parsing. Catch native parse
   failures, including duplicate keys and invalid table redefinitions.
2. Inspect parsed values before normalization or serialization. Reject TOML
   date and time objects and non-finite numbers. Require quotes for dates
   intended as strings. TOML has no null value. Omit optional fields.
3. Preserve the existing 64-level and 20,000-value limits, strict ArkType
   schemas and semantic checks. Check the resolved layout too. These checks
   bound work after parsing. They cannot limit the native parser's internal
   allocations in the same way as the current YAML lexer checks.
4. Normalize paths and publish a snapshot only after validation succeeds.
   A failed reload keeps the last valid snapshot and leaves runs untouched.

Always report the filename and a useful message. Include field paths for
schema and semantic errors and retain multiple diagnostics where available.
For example, `commands.api.env.PORT` can explain that a string was expected
and suggest `"4100"`. A duplicate TOML key may yield only the filename and
the native message `Cannot redefine key 'title'`.

Line and column numbers are best effort. Include them only when they identify
the configuration source reliably. Do not treat JavaScript stack locations
as TOML coordinates. Accept this reduction in precision to avoid maintaining
a second parser or a custom source map.
