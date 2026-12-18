# Build a development workspace

<!-- Teach configuration through one cumulative example. Update the steps and expected results when syntax, discovery or dashboard behavior changes. -->

Start with a greeting and build a dashboard with a live process, a script,
an input prompt and a command from a second project. You can follow along
with [Avalon installed](../README.md#install) and a POSIX shell. The
[configuration reference](configuration-reference.md) lists every field.

## 1. Your first commands.toml

Use a fresh directory so you can experiment separately from your usual
configuration. In a terminal, create a project called `demo`.

```sh
mkdir -p ~/avalon-tutorial/config/projects/demo
cd ~/avalon-tutorial/config/projects/demo
vim commands.toml
```

Save the following file. The command defines what to run. The viewer puts
it on the dashboard. Every layout needs a root. Here, `[layout.root]`
defines the viewer directly.

```toml
version = 1
id = "tools"
title = "Development"

[commands.hello]
title = "Greeting"
run.shell = 'echo "Hello from Avalon"'

[layout.root]
id = "workspace"
type = "viewer"
kind = "command"
options.commandId = "hello"
```

Start Avalon in a second terminal and keep it running.

```sh
avalon --config-dir ~/avalon-tutorial/config
```

Open the URL printed in that terminal, including the token. Click **Run**
on **Greeting**. You should see `Hello from Avalon`. Change the greeting,
save, click **Reload**, then **Run** again to see the new text.

For the next five steps, insert each new command **above `[layout.root]`** in
`commands.toml`. Save and click **Reload** after each edit. Open **Commands**
to run any command, even one without a viewer.

## 2. Add a program and arguments

Let's check which Bun version the workspace uses.

```toml
[commands.version]
title = "Bun version"
run.executable = "bun"
run.args = ["--version"]
```

Run **Bun version** from **Commands**. Look in **Runs** for its output.
Each string in `args` is one argument, even if it contains spaces.
You can spread a longer list across lines.

```toml
[commands.summary]
run.executable = "printf"
run.args = [
  '%s\n',
  "Project ready",
  "Waiting for changes",
]
```

Run **summary**. The two messages appear on separate lines. The literal
string `'%s\n'` passes the backslash through to `printf`.

## 3. Write a multiline shell command

Simulate a service that writes a log entry every two seconds. Triple single
quotes preserve the shell script, including its quotes and backslashes.

```toml
[commands.worker]
title = "Worker"
run.shell = '''
while true
do
  printf 'Working at %s\n' "$(date +%T)"
  sleep 2
done
'''
```

Run **Worker**, open **Runs** and select the running process. Watch the
timestamps change, then click **Stop**. We'll give it a permanent panel later.

## 4. Run a script in a working directory

In the first terminal, still in `config/projects/demo`, create a script and
a directory for its work.

```sh
mkdir -p scripts build
cat > scripts/check.sh <<'EOF'
printf 'Checking %s in %s\n' "$1" "$PWD"
EOF
```

Add the following command.

```toml
[commands.check]
title = "Build check"
cwd = "build"
run.script = "scripts/check.sh"
run.interpreter = "/bin/sh"
run.args = ["demo"]
```

Run **Build check**. The output ends in `/demo/build`. Avalon finds the
script relative to `commands.toml` and runs it from `build`. The interpreter
reads the script directly, so it needs no executable bit.

Here `build` is relative to the file's working directory. To work outside
the project, you can also set `cwd` to an existing absolute path or a path
starting with `~/`. The script still comes from the same directory.

## 5. Prompt for a fresh value

Add a mock login. `PROFILE` is fixed, while `CODE` comes from the prompt.
Use the demo value below, never a real one-time password (OTP).

```toml
[commands.login]
title = "Demo login"
inputs.otp = { label = "Demo OTP", secret = true }
env.PROFILE = "local"
env.CODE = { input = "otp" }
run.shell = '''
if [ "$CODE" = "001234" ]
then
  echo "Signed in to $PROFILE"
else
  echo "Invalid demo code"
  exit 1
fi
'''
```

Run **Demo login** and enter `001234`. Expect `Signed in to local`. Run it
again to see a fresh prompt. The leading zeroes survive because inputs are
strings. Masking hides the field while typing. A command can still print its
inputs, so keep secrets out of logs.

## 6. Try privileged execution (optional)

You can skip this step. On Ubuntu with GNOME, start Avalon in your desktop
session. Only run these checks if you have permission to elevate privileges.

```toml
[commands.sudo-check]
sudo = true
run.executable = "sudo"
run.args = ["-n", "id", "-u"]

[commands.root-check]
root = true
run.executable = "/usr/bin/id"
run.args = ["-u"]
```

Both checks print `0` on success. For **sudo-check**, Avalon authenticates
first. The command then calls `sudo -n` itself, which can fail if local policy
requires another password. For **root-check**, Polkit authorizes the whole
command. See [privileged execution](configuration-reference.md#privileged-execution)
for desktop helpers and restrictions.

## 7. Arrange viewers in a stack

Replace everything from `[layout.root]` to the end of the file. Keep the commands
above it. A horizontal stack puts the worker beside the build check.

```toml
[layout.root]
id = "workspace"
type = "stack"
options.direction = "horizontal"
items = [
  {
    size = "2fr",
    content = { id = "logs", type = "viewer", kind = "command", options.commandId = "worker" },
  },
  {
    size = "1fr",
    content = { id = "check", type = "viewer", kind = "command", options.commandId = "check" },
  },
]
```

Reload. The worker gets twice as much space as the check. Run either command
directly from its panel. **Greeting** is still available in **Commands**.

## 8. Extract layout fragments

As the panels grow, it gets harder to see the arrangement among the viewer
fields. Replace everything from `[layout.root]` onward. Give each viewer a
name and use those names in two arrangements, a stack and a tab group.
Start with the stack by selecting `split` as the root.

```toml
[layout]
height = 0.75
root = { ref = "split" }

[layout.fragments.split]
type = "stack"
options.direction = "horizontal"
items = [
  { size = "2fr", content = { ref = "logs" } },
  { size = "1fr", content = { ref = "check" } },
]

[layout.fragments.compact]
type = "tabs"
options = { label = "Tools", orientation = "horizontal" }
items = [
  { id = "worker", label = "Worker", content = { ref = "logs" } },
  { id = "build", label = "Build", content = { ref = "check" } },
]

[layout.fragments.logs]
type = "viewer"
kind = "command"
options.commandId = "worker"

[layout.fragments.check]
type = "viewer"
kind = "command"
options.commandId = "check"
```

Reload. The dashboard should look identical. The name `logs` supplies the
viewer ID, while `worker` selects the command.

### Try two arrangements

Change `root = { ref = "split" }` to `root = { ref = "compact" }` and reload.
Switch between **Worker** and **Build**. The tabs display the same two
commands that appeared side by side in the stack.

Both arrangements can refer to the same viewers because only one is active.
Placing both on the dashboard at once would use each fragment twice.
See [fragment resolution rules](configuration-reference.md#fragment-resolution-rules).

## 9. Combine a grid and tabs

Replace everything from `[layout]` onward with the following grid. It keeps
the worker on the left and places a tab group on the right. The tabs refer
to two more fragments. A wrapper gives the group a heading.

```toml
[layout]
root = { ref = "workspace" }

[layout.fragments.workspace]
type = "grid"
options.columns = ["2fr", "1fr"]
options.rows = ["1fr"]
items = [
  { column = 1, row = 1, content = { ref = "logs" } },
  { column = 2, row = 1, content = { ref = "tools" } },
]

[layout.fragments.tools]
type = "tabs"
options = { label = "Tools", orientation = "horizontal" }
wrap = [{ type = "withTitle", options.title = "Project tools" }]
items = [
  { id = "build", label = "Build", content = { ref = "check" } },
  { id = "auth", label = "Login", content = { ref = "login" } },
]

[layout.fragments.logs]
type = "viewer"
kind = "command"
options.commandId = "worker"

[layout.fragments.check]
type = "viewer"
kind = "command"
options.commandId = "check"

[layout.fragments.login]
type = "viewer"
kind = "command"
options.commandId = "login"
```

Reload and switch between **Build** and **Login**. The worker stays visible.
Grid columns and rows start at 1.

## 10. Follow a background process

Start **Worker** if it is stopped. Switch tabs, run **Build check** and click
**Reload**. The worker keeps printing timestamps throughout.

Click **Run** on **Worker** again. The viewer follows the newest run.
Open **History** and select the older run to see its output. A green dot
marks each active run. Stop the older run from its tab, close **History**,
then stop the remaining run from the viewer. Closing a panel or reloading
doesn't stop a process.

## 11. Separate commands from the dashboard

Keep `commands.toml` for commands. Move everything starting at `[layout]`
into a new file beside it called `dashboard.commands.toml`. Put these fields
at the very top of the new file, before `[layout]`.

```toml
version = 1
id = "dashboard"
title = "Development"
```

In the new file, replace the three viewer tables with the versions below.
Keep the grid and tabs. Each viewer now includes a file ID.

```toml
[layout.fragments.logs]
type = "viewer"
kind = "command"
options = { fileId = "tools", commandId = "worker" }

[layout.fragments.check]
type = "viewer"
kind = "command"
options = { fileId = "tools", commandId = "check" }

[layout.fragments.login]
type = "viewer"
kind = "command"
options = { fileId = "tools", commandId = "login" }
```

Save both files and reload. The same three commands should be available
in the layout. `tools` comes from `id` in `commands.toml`. You can rename
that file to `tools.commands.toml` without changing the references.

## 12. Connect an external project

Imagine a second project maintains its own build check. Create a directory
outside `config` and edit its command file.

```sh
mkdir -p ~/avalon-tutorial/website
vim ~/avalon-tutorial/website/commands.toml
```

```toml
version = 1
id = "checks"

[commands.build]
title = "Website check"
run.shell = 'echo "Checking $PWD"'
```

Register it in a new file, `~/avalon-tutorial/config/config.toml`.
The path starts at the directory containing `config.toml`.

```toml
version = 1

[projects.website]
path = "../website"
```

In `dashboard.commands.toml`, replace just the `check` fragment.

```toml
[layout.fragments.check]
type = "viewer"
kind = "command"
options = { projectId = "website", fileId = "checks", commandId = "build" }
```

Reload and run **Website check** in the **Build** tab. Its output ends in
`/avalon-tutorial/website`. The dashboard still belongs to `demo`, while the
command and its working directory come from `website`.

You now have a dashboard spanning two projects. To open it again, use the
same `avalon --config-dir ~/avalon-tutorial/config` command. For your regular
workspace, see [configuration discovery](configuration-reference.md#configuration-discovery).
