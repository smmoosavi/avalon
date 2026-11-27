# Command Center

A minimal React frontend connected to a Bun backend through tRPC. The dummy UI checks the backend status and sends a message to a validated echo mutation. The backend provides terminal command APIs; terminal UI and application orchestration are not implemented yet.

## Requirements

- Bun 1.4.4 or newer for the runtime and build tooling
- `ps` with `pgid`, `sid`, and `stat` columns for PTY session cleanup (verified on Linux)
- pnpm 12.15.0 for dependency management (pinned in `package.json`)

## Development

```sh
pnpm install
pnpm dev
```

Open the token URL printed in the terminal (`http://127.0.0.1:5173/#token=…`). This starts Vite with React hot reload and a Bun server on port 3000. Restart `pnpm dev` after backend changes; stopping it cleans up command processes and stops both servers. Each process can also run separately with `pnpm dev:client` and `pnpm dev:server`.

The browser uses `/api/trpc`; Vite proxies `/api` to Bun during development. Set `PORT` to change the backend port for both the server and proxy:

```sh
PORT=3001 pnpm dev
```

## Build and run

```sh
pnpm build
pnpm start
```

Open the token URL printed in the terminal (`http://127.0.0.1:3033/#token=…`). The server binds to `127.0.0.1`. Use `--port 4040` (or `-p 4040`) to choose a port; the command-line value overrides `PORT`, which overrides the default 3033.

The build runs Vite using Bun, embeds the generated HTML/CSS/JS into the backend, and bundles everything with `Bun.build`. The resulting executable JavaScript file is `./command-center`:

```sh
./command-center
./command-center --port 4040
./command-center --help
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
scripts/dev.ts    Starts and stops Vite and Bun together
scripts/build.ts  Vite build and single-file Bun bundle
scripts/smoke.ts  Runs the bundled app from a temporary directory
```

The client imports `AppRouter` only as a TypeScript type. Backend code stays out of the browser bundle. The API exposes the command procedures documented below, plus:

- `status` query: backend name, runtime, and server timestamp
- `echo` mutation: trims and validates a message of 1–200 characters, then returns it

TanStack Query manages loading, error, and mutation state in the dummy UI. Command session services use the same tRPC transport and packaging setup.

The UI uses Material UI with its default Emotion styling engine. `src/client/AppProviders.tsx` supplies the shared TanStack Query client, MUI `ThemeProvider`, and `CssBaseline` with native dark color-scheme support. Customize the fixed dark palette, system font stack, and component defaults in `src/client/theme.ts`; new MUI components beneath the root receive this theme automatically. The dummy form keeps stable button labels and guards repeated requests without pending-state layout changes.

## Verification

```sh
pnpm check
```

This runs typechecking, lint, HTTP API tests, the production build, and an artifact smoke check. The smoke check copies only the bundle to a temporary directory, starts it on an available port, and verifies embedded frontend assets, authenticated tRPC query and mutation requests, and command output replay over SSE.

Individual checks are available as `pnpm typecheck`, `pnpm lint`, `pnpm test`, and `pnpm smoke` (after a build).

## Command APIs

Commands belong to the backend, independently of attached browsers. The API runs an executable and argument array directly. To use shell syntax, explicitly start a shell, for example `{ executable: 'bash', args: ['-c', 'your command'] }`.

| Procedure | Type | Input / result |
| --- | --- | --- |
| `commands.start` | Mutation | `{ executable, args?, cwd?, label?, cols?, rows? }` → `{ id }` |
| `commands.list` | Query | Running and finished command metadata, including timestamps, status, exit code, signal, terminal size, and last retained sequence |
| `commands.output` | Subscription | `{ id, afterSequence? }` → replay followed by live output and an exit event |
| `commands.write` | Mutation | `{ id, data }` → write text or terminal control characters |
| `commands.resize` | Mutation | `{ id, cols, rows }` → resize the terminal |
| `commands.stop` | Mutation | `{ id }` → send SIGTERM to all process groups in the PTY session, escalating to SIGKILL after two seconds; repeat calls are safe |

Every command uses a Bun PTY, with stdout and stderr merged in terminal order. Output events contain `{ type: 'output', sequence, timestamp, encoding: 'base64', data }`; base64 preserves binary bytes, escape sequences, and split UTF-8 characters. Decode each chunk to bytes and feed them to a terminal renderer or a streaming text decoder. Exit events contain `{ type: 'exit', sequence, timestamp, exitCode, signal }` and follow all captured output.

The typed client uses authenticated SSE for subscriptions and HTTP for other operations. Subscription callbacks receive tracked events as `{ id, data: CommandEvent }`. `afterSequence` is exclusive and defaults to zero (replay everything). tRPC also supplies `lastEventId` on automatic reconnect, which takes precedence over `afterSequence`. Finished-command subscriptions replay retained events and then complete. Unsubscribing only detaches the viewer; it does not stop the command. Write and resize requests are rejected after exit.

`CommandManager` accepts an injected `OutputStore` with asynchronous `append(commandId, event)` and finite snapshot `read(commandId, afterSequence)` methods. `append` must resolve only once the event is readable; `read` yields retained events in ascending sequence order, excluding the cursor. `MemoryOutputStore` is the default and retains all output and exit events without truncation, including finished commands, for the backend's lifetime. Large output consumes memory; there is no automatic eviction or disk persistence yet. A retention write failure is surfaced in metadata and subscriptions, and the command is terminated rather than silently losing output.

Server integrations can inject a custom store with `createServer({ outputStore })`; direct users can construct `new CommandManager(outputStore)`. Use `instance.close()` to stop the HTTP listener and command processes together. The CLI also does this on SIGINT/SIGTERM. Backend shutdown ends running commands and discards the default memory history. File configuration and auto/manual orchestration are not implemented.
