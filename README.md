# Command Center

A minimal React frontend connected to a Bun backend through tRPC. The dummy UI checks the backend status and sends a message to a validated echo mutation. Terminal sessions and application logic are not implemented yet.

## Requirements

- Bun 1.3 or newer for the runtime and build tooling
- pnpm 12.15.0 for dependency management (pinned in `package.json`)

## Development

```sh
pnpm install
pnpm dev
```

Open <http://127.0.0.1:5173>. This starts Vite with React hot reload and a Bun server with watch mode on port 3000. Stopping the development script stops both processes. Each process can also run separately with `pnpm dev:client` and `pnpm dev:server`.

The browser uses `/api/trpc`; Vite proxies `/api` to Bun during development. Set `PORT` to change the backend port for both the server and proxy:

```sh
PORT=3001 pnpm dev
```

## Build and run

```sh
pnpm build
pnpm start
```

Open <http://127.0.0.1:3000>. The server binds to `127.0.0.1`; set `PORT` to use another port.

The build runs Vite using Bun, embeds the generated HTML/CSS/JS into the backend, and bundles everything with `Bun.build`. The resulting executable JavaScript file is `./command-center`:

```sh
./command-center
```

You can copy this file to another directory or machine and run it with Bun installed. It does not need `dist/`, the source tree, pnpm, or `node_modules` at runtime. The Bun runtime itself is not embedded.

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
