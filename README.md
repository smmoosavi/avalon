# Avalon

<!-- Keep setup and current usage accurate. Mention temporary UI only when it changes what users can do. -->

Avalon is a command center for running configured commands and following their live output.

The dashboard groups titled command layouts by project. Select a project heading to collapse or expand its layouts. The theme button shows the current mode. Click it to cycle through **Light**, **Dark**, and **Auto**. Auto follows your system appearance by default. The browser remembers your choice when local storage is available. After editing configuration files, click **Reload**. If the configuration is invalid, the page shows diagnostics and keeps the last valid data visible. If the server rejects your access token, the dashboard is hidden. Open the latest URL printed in the terminal to reconnect.

## Requirements

- Bun 1.4.4 or newer for the backend, artifact bundling, orchestration/smoke scripts, and existing `bun:test` suite
- Node.js 24 or newer for Vite, Storybook, and Vitest CLIs
- `ps` with `pgid`, `sid`, and `stat` columns for PTY session cleanup (verified on Linux)
- pnpm 12.15.0 for dependency management (pinned in `package.json`)

## GitHub Releases

Download the `avalon` asset from the repository’s **Releases** page. You need Bun 1.4.4 or newer and `ps` as described above. Restore the executable permission after downloading, then run the CLI.

```sh
chmod +x ./avalon
./avalon --help
./avalon
```

To publish a release, push a tag such as `v0.1.0` on the intended commit. Every pushed tag without a slash is eligible. Tags containing `-alpha`, `-beta`, or `-rc` (for example, `v0.1.0-beta.1`) produce prereleases.

GitHub Actions runs `pnpm check`, Chromium story tests, and the static Storybook build on pull requests, pushes to `main`, and those tags. Once all checks pass on a tag, it publishes the smoke-tested `avalon` file with generated release notes.

## Development

```sh
pnpm install
pnpm dev
```

Open the token URL printed in the terminal (`http://127.0.0.1:5173/#token=…`). This starts Vite with React hot reload and a Bun server on port 3000. Restart `pnpm dev` after backend changes; stopping it cleans up command processes and stops both servers. Each process can also run separately with `pnpm dev:client` and `pnpm dev:server`.

To preview the example dashboard, run `pnpm dev --config-dir fixtures/main` from the repository root. The **Greetings** layout shows the local and external greeting commands side by side. Use the vertical tabs below them to switch between a vertical stack, a horizontal stack, and a 2×2 grid.

The supported desktop for privileged commands is Ubuntu with GNOME. Start the backend in your desktop session. In **tools**, [Check sudo access](docs/command-file-schema.md#sudo-and-execution) uses Zenity by default and accepts a custom `SUDO_ASKPASS` helper. [Check root access](docs/command-file-schema.md#running-as-root) runs `id -u` as root through Polkit.

The browser uses `/api/trpc`; Vite proxies `/api` to Bun during development. Set `PORT` to change the backend port for both the server and proxy:

```sh
PORT=3001 pnpm dev
```

Vite also reads `PORT` from its mode-specific `.env` files; a shell `PORT` takes precedence. When running client and backend separately, keep their port settings aligned.

## Running commands

Open **Commands** to browse every configured command, including those outside layouts. Open **Runs** to inspect retained output or stop a live run, even after its command is removed. Both lists work without layouts.

Click **Run** to start a command. If the command declares inputs, enter fresh values and click **Run** in the dialog. **Cancel** starts nothing. Each click after a launch completes can start another run, even while the previous one is running. Every viewer of the command follows its latest run, even after it finishes. The dashboard’s **Stop** button targets only that run. Earlier runs continue in the background.

Click **History** to browse the command’s retained runs in vertical tabs, newest first. A green dot on **History** means at least one run is active. Each running tab has the same dot. Select a tab to see its output and use **Stop** inside the dialog to stop that run. The dashboard keeps following the latest run.

If the configuration has changed on the server, click **Reload**, review the updated command and click **Run** again. Closing the browser or reloading configuration leaves runs active. By default, the backend retains output and metadata in memory until restart. Large logs consume memory.

## Build and run

```sh
pnpm build
pnpm start
```

Open the token URL printed in the terminal (`http://127.0.0.1:3033/#token=…`). The server binds to `127.0.0.1`. Use `--port 4040` (or `-p 4040`) to choose a port; the command-line value overrides `PORT`, which overrides the default 3033.

The build runs Vite using Node.js, embeds the generated HTML/CSS/JS into the backend, and bundles everything with `Bun.build`. The resulting executable JavaScript file is `./avalon`:

```sh
./avalon
./avalon --config-dir fixtures/main
./avalon --port 4040
./avalon --help
```

You can copy this file to another directory or machine and run it with Bun and `ps` installed. It does not need `dist/`, the source tree, pnpm, or `node_modules` at runtime. The Bun runtime itself is not embedded.

## Local authentication

The server generates a random access token and prints a browser URL containing `#token=…` at startup. Open that URL to connect. The frontend stores the token under `command-center.access-token` in `sessionStorage`, removes it from the URL with `history.replaceState`, and sends it in an `Authorization: Bearer …` header on every tRPC request. Refreshing the same tab retains access; a new session can use the printed URL again.

All `/api` routes require a valid token; frontend assets remain accessible so the app can load. The server checks the request host and origin, rejects cross-site requests, and marks API responses `no-store`. During development only the configured Vite origin is additionally allowed, and Vite rewrites the proxied Host header to the backend host.

Production restarts generate a new token: reopen the latest terminal URL to replace an expired session token. Each `pnpm dev` run uses one token; restarting the development script generates a new one. If starting the client and server separately, use the URL printed by `pnpm dev:server`.

## Structure

```text
src/client/       React UI, TanStack Query, typed tRPC client
src/server/       Bun HTTP listener, tRPC router, embedded asset serving
src/server/document-store/  Generic JSON documents in memory or caller-owned SQLite
scripts/dev.ts    Starts and stops Vite and Bun together
scripts/build.ts  Vite build and single-file Bun bundle
scripts/smoke.ts  Runs the bundled app from a temporary directory
```

The backend [JSON document store](src/server/document-store/README.md) provides
`get`, `put`, `delete`, and literal-prefix `list` operations with matching memory
and SQLite behavior. It is available for future consumers; startup and command
output retention do not use it yet.

The client imports `AppRouter` only as a TypeScript type. Backend code stays out of the browser bundle. The API exposes the command procedures documented below, plus:

- `status` query: backend name, runtime, and server timestamp
- `echo` mutation: trims and validates a message of 1–200 characters, then returns it

TanStack Query manages the active snapshot and reload mutation. Dashboard viewers use react-wire for terminal actions and output. The app injects a small data/source boundary so its Chromium stories do not load browser authentication or contact a real server.

The UI uses Material UI with its default Emotion styling engine. `src/client/AppProviders.tsx` supplies the shared TanStack Query client, MUI `ThemeProvider`, and `CssBaseline` with native color-scheme support through `AppThemeProvider`. Customize the light and dark palettes, system font stack, and component defaults in `src/client/theme.ts`; new MUI components beneath the root receive this theme automatically. The dashboard keeps Run and Stop labels stable and guards duplicate requests.

## Verification

```sh
pnpm check
```

This runs typechecking, lint, HTTP API tests, the production build, and an artifact smoke check. The smoke check copies only the bundle to a temporary directory, starts it on an available port, and verifies embedded frontend assets, authenticated tRPC query and mutation requests, and command output replay over SSE.

Individual checks are available as `pnpm typecheck`, `pnpm lint`, `pnpm test`, and `pnpm smoke` (after a build).

## Storybook

```sh
pnpm storybook
pnpm build-storybook
```

Development runs at `http://127.0.0.1:6006` without opening a browser and fails if that port is occupied. The static build writes to the ignored `storybook-static/` directory. Both scripts invoke Storybook's CLI directly using Node.js. Vite and Vitest also use their standard CLIs; pnpm remains the package manager. Bun is retained for code that depends on Bun APIs: the backend, backend artifact bundling, development orchestration, smoke checks, and the existing `bun:test` suite. Telemetry is disabled before CLI startup and in the configuration.

Storybook 10.6.9 and `@storybook/react-vite` 10.6.9 provide the CLI and framework. The framework and builder's published Vite peer range includes `^8.0.0`; the framework/renderer accept React and React DOM `^19.0.0` and TypeScript `>=4.9.x`. These ranges cover the existing React 19.3.1, Vite 8.3.8, and TypeScript 7.0.2 without changing their versions. `pnpm-workspace.yaml` permits only esbuild's required install script. The pre-existing `@forminator/react-wire` React 18 peer warning remains unchanged.

`.storybook/main.ts` discovers `src/{client,shared}/**/*.stories.@(ts|tsx)` and reuses the Vite React configuration while removing the app API proxy. `.storybook/preview.tsx` provides the light theme and MUI `CssBaseline` for component stories. Full-app stories supply `AppThemeProvider` with isolated preferences. It does not import the running app, `AppProviders`, app-wide DOM CSS, authentication code, or the API client. Components needing data should use story-local fixtures/providers. Keep stories independent of backend availability and stored tokens.

Shared component stories live alongside their modules in `src/shared`. The Vitest addon supplies browser testing. Stable CSF 3 stories use `Meta`, `StoryObj`, and `satisfies`. Stories and preview are checked by the browser TypeScript project; the main and Vitest configurations are checked by the tooling project with Bun types.

### Storybook browser tests

```sh
pnpm exec playwright install chromium --only-shell
pnpm test:storybook
```

Install Chromium's headless shell once after dependency installation (and again when the Playwright version changes). On Linux hosts missing browser system libraries, use `pnpm exec playwright install-deps chromium`. No Firefox or WebKit installation is needed. Failure screenshots under `test-results/` are ignored.

`test:storybook` runs Vitest's named `storybook` project once, headlessly, using the Vitest CLI directly (Node.js 20, 22, or 24+), with Playwright launching real Chromium. It needs neither the app backend nor a running Storybook server. `vitest.config.ts` uses the same Vite React plugin without inheriting the app server's API proxy; the Storybook plugin applies `.storybook/main.ts` and automatically provisions the preview annotations in Storybook 10.6.9. No custom setup file is needed. Each story is rendered with the shared MUI decorator, then its `play` function verifies the component behavior, including button loading, dialog dismissal, submit lifecycle, dirty tracking and ANSI rendering.

The browser test dependencies are `@storybook/addon-vitest` 10.6.9, `vitest` and `@vitest/browser-playwright` 4.1.12, and `playwright` 1.65.1. Vitest 4.1.12's Vite peer range includes Vite 8, and the addon accepts Vitest 4. The setup follows ptpanel's named-project and Chromium approach, without its application preparation or coverage infrastructure. `pnpm test` still runs the existing Bun tests; `pnpm check` retains the existing production verification. Run `pnpm check && pnpm test:storybook` to validate both suites. No backend tests run through Vitest.

Validate with `pnpm check`, `pnpm test:storybook`, and `pnpm build-storybook`. Dashboard stories exercise duplicate guards, streaming, failures, automatic switching to the latest run, Stop, and replay. The Bun API suite also runs the app shell adapter through authenticated HTTP/SSE and `CommandOutputSource`, checking incremental output from a safe quoted pipeline and cleaning up its server/processes. The static build emits Vite's warning about a Storybook chunk exceeding 500 kB; the build succeeds. These are rendering and interaction tests, not screenshot comparisons.

Official documentation read for this setup (2026-11-27):

- [React with Vite framework and manual installation](https://storybook.js.org/docs/get-started/frameworks/react-vite)
- [Installation and requirements](https://storybook.js.org/docs/get-started/install)
- [Configuration and story discovery](https://storybook.js.org/docs/configure)
- [Vite builder and configuration reuse](https://storybook.js.org/docs/builders/vite)
- [Decorators and preview providers](https://storybook.js.org/docs/writing-stories/decorators)
- [Writing CSF stories](https://storybook.js.org/docs/writing-stories)
- [TypeScript stories, Meta, StoryObj, and satisfies](https://storybook.js.org/docs/writing-stories/typescript)
- [TypeScript integration](https://storybook.js.org/docs/configure/integration/typescript)
- [Static builds](https://storybook.js.org/docs/sharing/publish-storybook)
- [CLI options](https://storybook.js.org/docs/api/cli-options)
- [Telemetry opt-out](https://storybook.js.org/docs/configure/telemetry)
- [Vitest addon, manual configuration, and annotation provisioning](https://storybook.js.org/docs/writing-tests/integrations/vitest-addon)
- [Storybook interaction testing](https://storybook.js.org/docs/writing-tests/interaction-testing)
- [Vitest browser mode](https://vitest.dev/guide/browser/)
- [Vitest Playwright provider](https://vitest.dev/guide/browser/playwright)
- [Playwright browser installation](https://playwright.dev/docs/browsers)

## Command APIs

Commands belong to the backend, independently of attached browsers. The API runs an executable and argument array directly. To use shell syntax, explicitly start a shell, for example `{ executable: 'bash', args: ['-c', 'your command'] }`.

| Procedure | Type | Input / result |
| --- | --- | --- |
| `definitions.list` | Query | Active directory, revision, projects, files, definitions and resolved paths |
| `definitions.reload` | Mutation | New revision on success or diagnostics on failure |
| `definitions.launch` | Mutation | `{ definition, revision, inputs }` → `{ id }` |
| `commands.start` | Mutation | `{ executable, args?, env?, redact?, cwd?, label?, cols?, rows? }` → `{ id }` |
| `commands.list` | Query | Running and finished command metadata, including timestamps, status, exit code, signal, terminal size, and last retained sequence |
| `commands.output` | Subscription | `{ id, afterSequence? }` → replay followed by live output and an exit event |
| `commands.write` | Mutation | `{ id, data }` → write text or terminal control characters |
| `commands.resize` | Mutation | `{ id, cols, rows }` → resize the terminal |
| `commands.stop` | Mutation | `{ id }` → send SIGTERM to all process groups in the PTY session, escalating to SIGKILL after two seconds; repeat calls are safe |

Every command uses a Bun PTY, with stdout and stderr merged in terminal order. Output events contain `{ type: 'output', sequence, timestamp, encoding: 'base64', data }`; base64 preserves binary bytes, escape sequences, and split UTF-8 characters. Decode each chunk to bytes and feed them to a terminal renderer or a streaming text decoder. Exit events contain `{ type: 'exit', sequence, timestamp, exitCode, signal }` and follow all captured output.

The typed client uses authenticated SSE for subscriptions and HTTP for other operations. Subscription callbacks receive tracked events as `{ id, data: CommandEvent }`. `afterSequence` is exclusive and defaults to zero (replay everything). tRPC also supplies `lastEventId` on automatic reconnect, which takes precedence over `afterSequence`. Finished-command subscriptions replay retained events and then complete. Unsubscribing only detaches the viewer; it does not stop the command. Write and resize requests are rejected after exit.

`CommandManager` accepts an injected `OutputStore` with asynchronous `append(commandId, event)` and finite snapshot `read(commandId, afterSequence)` methods. `append` must resolve only once the event is readable; `read` yields retained events in ascending sequence order, excluding the cursor. `MemoryOutputStore` is the default and retains all output and exit events without truncation, including finished commands, for the backend's lifetime. Large output consumes memory; there is no automatic eviction or disk persistence yet. A retention write failure is surfaced in metadata and subscriptions, and the command is terminated rather than silently losing output.

The CLI validates configuration before listening. The synchronous `createServer()` helper starts with no active snapshot by default. Call `definitions.reload` before listing or launching definitions, or pass `createServer({ configuration })` with an `ActiveConfiguration` whose `await configuration.reload()` returned `ok: true`.

Server integrations can inject a custom store with `createServer({ outputStore })`; direct users can construct `new CommandManager(outputStore)`. Use `instance.close()` to stop the HTTP listener and command processes together. The CLI also does this on SIGINT/SIGTERM. Backend shutdown ends running commands and discards the default memory history. The [configuration guide](docs/configuration-files.md) describes manual definition launches through the API.

## Live terminal output

`src/shared/live-terminal` exports `LiveTerminal`, `TerminalOutputSource`,
`TerminalOutputSnapshot`, `TerminalOutputItem`, `TerminalTextRun`,
`TerminalOutputBuffer`, and `LiveTerminalProps`. The view needs immutable display
lines containing styled text runs, a stable snapshot, change notifications, and
a readable completion/error detail. It has no command IDs, byte encodings, cursors, event
unions, or tRPC dependencies. In-memory sources work without the app or backend.

`src/client/command-output` exports `CommandOutputSource`, a lazy adapter for an
already selected command. For example, in an application component with an
injected client and an existing command ID:

```tsx
const source = useMemo(
  () => new CommandOutputSource(client.commands.output, commandId),
  [client, commandId],
)
return <LiveTerminal source={source} />
```

Import `useMemo` from React, `LiveTerminal` from `src/shared/live-terminal`, and
`CommandOutputSource` from `src/client/command-output`. Keep the source stable
between renders. Neither module imports `client/api.ts` or starts commands.

The adapter shares one subscription among attached viewers. The last detach
unsubscribes without stopping the command. It retains display items, ANSI parser state, cursor, and partial
UTF-8 bytes for reattachment; old callbacks and replayed sequences are ignored.
The tRPC link handles automatic SSE reconnect, while a fresh attachment uses the
adapter's retained cursor. Completion flushes the decoder and retains the exit
code or signal as readable status. Errors preserve output; detaching every viewer
and reattaching retries a failed stream. An unexpected stream end reports failure.
Completed sources need no further connection. Sources should be scoped to their
command and discarded when their retained history is no longer needed.

The adapter passes only new decoded text to the shared `TerminalOutputBuffer`.
The buffer parses ANSI incrementally, retaining formatting and unfinished escape
sequences across appends. Its `append(text)` returns immutable display items, one
per row (including the newline), with an optional unfinished last row. Unchanged
items retain object identity; edited rows keep their IDs while their runs are
replaced. Each run contains literal text and its display style, with no transport
metadata. Other sources can use this buffer or supply their own display items.

`LiveTerminal` memoizes each line and reuses the existing terminal styles and
text-run renderer. Only new or changed lines recreate their text elements; old
history is not reparsed. The item array is still copied and React still traverses
line references, so updates are not constant-time for arbitrarily large histories.
A long unfinished line also requires updating that line's runs.

The buffer handles carriage return (`\r`), cursor-up (`ESC[nA`, default one
row), and erase-line (`ESC[K`, `ESC[1K`, `ESC[2K`: cursor to end, start through
cursor, or the whole row). Erasing preserves the cursor column. Repeating
cursor-up and whole-row erase clears a multi-line footer, allowing a logger to
write a new message and redraw its footer in place. Partial control sequences
are retained across chunks. Cleared rows remain blank rather than deleting rows.
This is a limited log display: columns count Unicode code points, without wide
character/combining-cell, automatic terminal wrapping, or screen/viewport
emulation. Other cursor and screen-clear commands are not implemented.

Completion is announced without a visible banner;
failures show a small accessible status below the preserved output. There is no
automatic scrolling, input, resize, stop control, or full terminal emulation. History is
unbounded in memory; very large logs will need a future
retention/virtualization design.

Live-output validation: `pnpm check`, `pnpm test:storybook`, and
`pnpm build-storybook`.

Terminal stories play stored lists of chunks, delays, and lifecycle events
without manual clicks. The table beneath each example shows arrived and queued
items, including literal newlines/escape sequences. Examples cover multi-line
chunks, lines split across chunks, and ANSI formatting spanning several arrivals.
The footer story also demonstrates split control sequences, replacing and
shrinking a two-row footer, clearing it, and retaining earlier log rows.
