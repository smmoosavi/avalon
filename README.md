# Avalon

<!-- Keep setup and current usage accurate. Mention temporary UI only when it changes what users can do. -->

Your local command center for development workflows, background processes, and live logs.

![Avalon showing live Gateway API logs, a running storefront preview, and a failed checkout integration test](docs/images/avalon.png)

## Install

Download the `avalon` asset from [GitHub Releases](https://github.com/smmoosavi/avalon/releases). You’ll need Bun 1.4.4 or newer and a version of `ps` that supports the `pgid`, `sid`, and `stat` columns.

From the download directory, run the following commands.

```sh
chmod +x ./avalon
mkdir -p ~/.local/bin
cp ./avalon ~/.local/bin/
```

If `~/.local/bin` is missing from your `PATH`, add `export PATH="$HOME/.local/bin:$PATH"` to your shell profile and open a new terminal.

Run `avalon --version` to print the installed version without starting the server. The dashboard shows the running version beside the Avalon heading. GitHub Actions tag builds show the exact tag name. Other builds show `dev-<short-hash>` for the checked-out Git commit.

## Quickstart

Create a demo project and open its command file. If you use an absolute `XDG_CONFIG_HOME`, replace `~/.config` with that directory.

```sh
mkdir -p ~/.config/avalon/projects/demo
vim ~/.config/avalon/projects/demo/commands.yaml
```

Save this example in `commands.yaml`.

```yaml
version: 1
id: demo
commands:
  hello:
    run:
      shell: echo "Hello from Avalon"
layout:
  type: viewer
  kind: command
  id: greeting
  options:
    commandId: hello
```

Run `avalon` in a terminal and open the URL it prints, including the token. Click **Run** on **hello** to see the greeting. Edit the message, save the file, then click **Reload** and **Run** again.

See [Configuration files](docs/configuration-files.md) for project discovery and [Command file schema](docs/command-file-schema.md) for command and layout options.

## Features

- Arrange commands in grids, stacks, and tabs. Start and stop services, follow live logs, and inspect previous runs.
- Declare `inputs` to prompt for fresh values on each run (e.g. OTP). Use `secret: true` to mask an input.
- Set `sudo: true` to preauthenticate before a command that calls `sudo` itself.
- Set `root: true` to run the entire command as root through Polkit on Linux. Choose either `root` or `sudo` for a command.
