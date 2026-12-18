# Configuration files

<!-- Explain where users put configuration and how it is discovered and reloaded. Update when those workflows or storage rules change. -->

Keep each project’s command files and supporting scripts together. Avalon reads
[TOML 1.1](https://toml.io/en/v1.1.0) files on startup and **Reload**. It ignores
YAML files. See the [file rules](command-file-schema.md#file-rules) for limits
and diagnostics.

## Directory structure

```text
~/.config/avalon/
  config.toml                  # Optional application configuration
  projects/
    foo/
      commands.toml
      development.commands.toml
      maintenance.commands.toml
      scripts/
        maintenance.sh
```

Each immediate directory under `projects/` is a project. Its directory name is
its project ID. Avalon loads both `commands.toml` and `*.commands.toml` directly
inside each project, in filename order. It orders projects by ID. Subdirectories
can hold scripts and other supporting files. Avalon skips them during discovery.

Each file can supply commands, a layout, or both. Projects without layouts
remain available as command sources and contribute no dashboard items.
See [Command files](command-file-schema.md#layout) for viewer examples.

## config.toml

```toml
version = 1

[projects.website]
path = "~/work/website/avalon"
```

- `version`: required; must be `1`.
- `projects`: optional map of external project IDs to `{ path }` references.
- Each external directory has the same structure as a local project directory:
  command files and any supporting scripts.
- Relative paths resolve against the configuration directory. Absolute paths and
  a leading `~/` are supported; environment-variable expansion is not.
- Local and external projects share one ID namespace. Duplicate IDs are errors.
- Local projects do not need entries here. With no application settings or
  external references, `config.toml` can be absent.

The backend handles [native askpass setup](command-file-schema.md#sudo-and-execution)
without a configuration field. Project working directories belong in command files.

## Startup and reload

```sh
./avalon
./avalon --config-dir ~/my-avalon
```

Avalon uses `$XDG_CONFIG_HOME/avalon` when `XDG_CONFIG_HOME` is an absolute path.
Otherwise it uses `~/.config/avalon`. An explicit `--config-dir` replaces the default;
directories are not merged. Relative CLI paths resolve against the launch
directory.

A missing default configuration opens an empty project list. An explicitly
selected directory must exist.

Open the printed token URL to view commands in each explicit layout.
Open **Commands** for every configured command, including those in projects without layouts.
Open **Runs** to browse all retained runs, including API runs without a definition
and runs whose command changed or was removed. Select a run to view output or stop it.
A missing command shows an error in its viewer. Add the command and reload to use it.
A missing [layout fragment](command-file-schema.md#layout-fragments) prevents
the whole configuration from loading.
Select a project heading to collapse or expand its layouts. After
editing files, click **Reload**. If reloading fails, the page shows diagnostics
and keeps the last valid data visible. Loading and reloading never run commands.

Click **Run** to start a command. If prompted, fill in every field and click
**Run** in the dialog. **Cancel** or Escape closes the dialog without launching.
Each attempt needs fresh values, including after a failure or configuration
change. If the dashboard reports a stale configuration, click **Reload** first.

Each viewer automatically shows the latest run of its command, including completed output
after reload. **Stop** targets the displayed run. Starting another run leaves
earlier runs active. Click **History** to see those runs in a dialog with one
vertical tab per run. Selecting a tab shows retained output and follows new
output while the run is active. A green dot marks running tabs and appears on
**History** whenever any run of that command is running. The dialog’s **Stop**
button targets the selected tab. Closing the dialog leaves runs active.

You can also launch commands through the authenticated tRPC API, including commands with inputs.

- Query `definitions.list` for the active snapshot. Its `directory` and `revision`
  accompany the discovered projects, files and normalized documents.
  Layout-only files have an empty command map. Resolve viewers against this
  full snapshot after each successful reload. Missing viewer targets do not
  block loading. Malformed references and duplicate identities still do.
- Call `definitions.reload` after editing files. Success returns `{ ok: true, revision }`
  with a new token even for unchanged files. Failure returns `{ ok: false, errors }`
  and keeps the previous snapshot. Overlapping reloads return a conflict.
- Call `definitions.launch` with `{ definition: { directory, projectId, fileId, commandId }, revision, inputs }`.
  Use the target project's ID and the target file's embedded ID, even when
  another project owns the layout. Supply exactly the declared strings, or `{}`
  for no inputs.
  A stale revision requires fetching the new snapshot and supplying fresh values.
  Success returns a run `{ id }`.

For native authentication, start the backend in the desktop session.
[`root = true`](command-file-schema.md#running-as-root) uses Polkit for the
entire command. With `sudo = true` on Ubuntu GNOME, the backend
uses Zenity when neither
`SUDO_ASKPASS` nor sudo's system helper is configured. A missing required helper
or cancellation prevents target execution. Credential caching depends on local
sudo policy and expiry.

Project directories must exist when loading. Command working directories and
scripts may be missing at startup. See [launch checks](command-file-schema.md#paths-and-identity).

## Editing and rerunning a command

Edit the TOML, reload the configuration, then launch the command again with the
new revision. No restart is required. Each launch takes all its settings from
one snapshot. Until a reload succeeds, launches use the previous snapshot.
Reloading never starts, stops or updates a run.

The two runs can overlap. In `commands.list`, they share the same `definition`
if the IDs are unchanged, but each has its own run `id` and keeps the `revision`
used at launch, even after the definition is removed. The revision identifies
the entire configuration snapshot. Raw `commands.start` runs have no configuration
revision.

Snapshots retain resolved script paths. External script contents are read from
disk when the interpreter opens them, so editing a script can affect execution
without a configuration reload.

## Application state

Planned: UI preferences will be stored in
`$XDG_STATE_HOME/command-center/state.sqlite`, falling back to
`~/.local/state/command-center/state.sqlite`. Custom configuration directories
do not change this location.

Fresh runtime inputs are not saved. Current runs and output remain in memory
until the backend stops.
