# Avalon

<!-- Keep setup and current usage accurate. Mention temporary UI only when it changes what users can do. -->

Run development commands, manage background services, and follow live logs in your browser or terminal.

## Commands

```sh
avalon tui       # Open the terminal dashboard (experimental)
avalon url       # Print the running server's private browser link
avalon stop      # Stop the server and all its commands
```

`avalon tui` starts a background server if needed. Press **q** to detach and leave commands running.

```sh
avalon           # Start the server in the foreground and print the browser link
avalon serve     # Same as avalon
avalon --version # Show the installed version
```

- Keep the browser link private. It includes your access token.
- If you set `--config-dir` or `--port`, use the same values for each command.
- Stopping the server clears run history.

![Avalon showing live Gateway API logs, a running storefront preview, and a failed checkout integration test](docs/images/avalon.png)

## Install

- Download `avalon` from [GitHub Releases](https://github.com/smmoosavi/avalon/releases).
- Install [Bun](https://bun.sh/) 1.4.4 or newer.
- Make sure `ps` supports the `pgid`, `sid`, and `stat` columns.

Run these commands from the download directory.

```sh
chmod +x ./avalon
mkdir -p ~/.local/bin
cp ./avalon ~/.local/bin/
```

If `~/.local/bin` is missing from `PATH`, add this line to your shell profile and open a new terminal.

```sh
export PATH="$HOME/.local/bin:$PATH"
```

## Quickstart

Create a demo project. If you use an absolute `XDG_CONFIG_HOME`, replace `~/.config` with that directory.

```sh
mkdir -p ~/.config/avalon/projects/demo
vim ~/.config/avalon/projects/demo/commands.toml
```

Save this example in `commands.toml`.

```toml
version = 1
id = "demo"

[commands.hello]
run.shell = 'echo "Hello from Avalon"'

[layout.root]
type = "viewer"
kind = "command"
id = "greeting"
options.commandId = "hello"
```

Choose a dashboard to run **hello**.

- **Terminal** — Run `avalon tui` and press **r**.
- **Browser** — Run `avalon`, open the printed link, and click **Run**. After editing the file, click **Reload** and **Run** again.

## Terminal shortcuts

### Layout mode (`l`)

Opens by default when configured. Press `l` to return to the selected command’s last pane.

| Keys | Action |
| --- | --- |
| `←` `↑` `↓` `→` | Move between visible panes. Grid positions use `[row,column]` |
| `t` | Cycle tabs in the current group |
| `[` / `]` | Switch layouts |

### Commands mode (`c`)

Lists every command once per project, including commands outside layouts.

| Keys | Action |
| --- | --- |
| `/` | Open Commands and search by command or project from any view |
| `↑` / `↓` | Select the previous or next command or search result |
| `Backspace` | Delete the last search character |
| `Enter` / `Esc` | Leave search |

### Shared shortcuts

| Keys | Action |
| --- | --- |
| `Shift+R` | Reload configuration from disk. Running commands continue. |
| `r` | Run the selection and prompt for any declared inputs |
| `s` | Stop the selected run |
| `i` / `Ctrl+G` | Send keys to a running command or return to the dashboard |
| `h` / `Tab` | Open the selected command’s history |
| `a` | Show all runs |
| `↑` / `↓` | Select a run in History or All Runs |
| `Esc` / `Tab` | Leave History or All Runs |
| `z` / `Enter` | Toggle full-screen output |
| `Page Up` / `Page Down` | Scroll through output |
| `End` | Return to live output |
| `q` / `Ctrl+C` | Detach and leave commands running |

- At an input prompt, press `Esc` or `Ctrl+C` to cancel without running.
- During search, `q` types a character and `Ctrl+C` detaches.
- In terminal input mode (`i`), all keys except `Ctrl+G` go to the running command.

## Configuration

- **Layouts** — Arrange commands in grids, stacks, and tabs.
- **Inputs** — Declare `inputs` to prompt on each run. Set `secret = true` to mask a value.
- **Privileges** — Choose `sudo = true` to authenticate before a command that calls `sudo`, or `root = true` to run the entire command as root through Polkit on Linux.

[Workspace tutorial](docs/tutorial.md) · [Configuration reference](docs/configuration-reference.md)
