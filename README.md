# Command Center

A minimal React frontend connected to a Bun backend through tRPC. The dummy UI checks the backend status and sends a message to a validated echo mutation. Terminal sessions and application logic are not implemented yet.

## Requirements

- Bun 1.4.4 or newer for the runtime and build tooling
- `ps` with `pgid`, `sid`, and `stat` columns for PTY session cleanup (verified on Linux)
- pnpm 12.15.0 for dependency management (pinned in `package.json`)

## Development

```sh
pnpm install
pnpm dev
```

Open the token URL printed in the terminal (`http://127.0.0.1:5173/#token=…`). This starts Vite with React hot reload and a Bun server with watch mode on port 3000. Stopping the development script stops both processes. Each process can also run separately with `pnpm dev:client` and `pnpm dev:server`.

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

Production restarts generate a new token: reopen the latest terminal URL to replace an expired session token. `pnpm dev` shares one token across backend watch reloads; restarting the development script generates a new one. If starting the client and server separately, use the URL printed by `pnpm dev:server`.

## Structure

```text
src/client/       React UI, TanStack Query, typed tRPC client
src/server/       Bun HTTP listener, tRPC router, embedded asset serving
scripts/dev.ts    Starts and stops Vite and Bun together
scripts/build.ts  Vite build and single-file Bun bundle
scripts/smoke.ts  Runs the bundled app from a temporary directory
```

The client imports `AppRouter` only as a TypeScript type. Backend code stays out of the browser bundle. The API currently exposes:

- `status` query: backend name, runtime, and server timestamp
- `echo` mutation: trims and validates a message of 1–200 characters, then returns it

TanStack Query manages loading, error, and mutation state in the dummy UI. Future command/session services can sit behind tRPC procedures without changing this transport or packaging setup.

## Verification

```sh
pnpm check
```

This runs typechecking, lint, HTTP API tests, the production build, and an artifact smoke check. The smoke check copies only the bundle to a temporary directory, starts it on an available port, and verifies embedded frontend assets plus tRPC query and mutation requests.

Individual checks are available as `pnpm typecheck`, `pnpm lint`, `pnpm test`, and `pnpm smoke` (after a build).
