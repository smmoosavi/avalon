# Configuration files

V1 schema, strict YAML parsing, directory discovery and path normalization are
implemented. Definition-based launching, Reload and saved preferences remain proposed. See the [boundary API](../src/shared/command-configuration/README.md).

Keep each project’s command files and supporting scripts together.

## Directory structure

```text
~/.config/command-center/
  config.yaml                  # Optional application configuration
  projects/
    foo/
      commands.yaml
      development.commands.yaml
      maintenance.commands.yaml
      scripts/
        maintenance.sh
```

Each immediate directory under `projects/` is a project. Its directory name is
its project ID. Load immediate `commands.yaml` and `*.commands.yaml` files,
without recursive scanning. Both forms may coexist; all discovered files are
loaded in deterministic filename order; projects are ordered by ID. Supporting
files can use subdirectories. No `project.yaml` is needed.

See [Command files](command-file-schema.md) for YAML fields and examples.

## config.yaml

```yaml
version: 1

projects:
  website:
    path: ~/work/website/command-center
```

- `version`: required; must be `1`.
- `projects`: optional map of external project IDs to `{ path }` references.
- Each external directory has the same structure as a local project directory:
  command files and any supporting scripts.
- Relative paths resolve against the configuration directory. Absolute paths and
  a leading `~/` are supported; environment-variable expansion is not.
- Local and external projects share one ID namespace. Duplicate IDs are errors.
- Local projects do not need entries here. With no application settings or
  external references, `config.yaml` can be absent.

V1 uses the backend's inherited `SUDO_ASKPASS` (or sudo's system-configured
askpass helper); no askpass field is needed here. The helper needs access to the
backend machine's graphical session. Project working directories belong in
command files.

## Startup and reload

```sh
command-center
command-center --config-dir ~/my-command-center
```

The default directory is `$XDG_CONFIG_HOME/command-center`, falling back to
`~/.config/command-center` when XDG_CONFIG_HOME is empty or not absolute. An explicit `--config-dir` replaces the default;
directories are not merged. Relative CLI paths resolve against the launch
directory.

A missing default configuration opens an empty project list. An explicitly
selected directory must exist. Loading configuration never executes commands.

The following Reload behavior is planned; restart the server to rediscover files today.

Use Reload configuration after editing files. Invalid changes show errors and
leave the previous configuration active. Existing runs continue and remain
available even if their definitions are removed. If a reload changes the
configuration while an input prompt is open, start again with a fresh prompt.

Project directories must exist when loading. Command working directories and
scripts may be missing at startup. See [launch checks](command-file-schema.md#paths-and-identity).

## Application state

Planned: UI preferences will be stored in
`$XDG_STATE_HOME/command-center/state.sqlite`, falling back to
`~/.local/state/command-center/state.sqlite`. Custom configuration directories
do not change this location.

Fresh runtime inputs are not saved. Current runs and output remain in memory
until the backend stops.
