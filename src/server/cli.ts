import { parseArgs } from 'node:util'

type LaunchOptions = { help: true; port?: never } | { help: false; port: number }

export function readLaunchOptions(defaultPort = 3033, args = process.argv.slice(2), envPort = Bun.env.PORT): LaunchOptions {
  const { values } = parseArgs({
    args,
    options: {
      port: { type: 'string', short: 'p' },
      help: { type: 'boolean', short: 'h' },
    },
    strict: true,
    allowPositionals: false,
  })
  if (values.help) return { help: true }
  const value = values.port ?? envPort ?? String(defaultPort)
  if (!/^\d+$/.test(value) || Number(value) > 65535) {
    throw new Error('Port must be an integer between 0 and 65535.')
  }
  return { help: false, port: Number(value) }
}

export function formatHelp(defaultPort = 3033): string {
  return `Usage: command-center [options]

Options:
  -p, --port <number>  Listen on this port (default: ${defaultPort}; 0 selects an available port)
  -h, --help           Show this help and exit

Environment:
  PORT                Override the default port; --port takes precedence

The server binds to 127.0.0.1 and prints a token URL for browser access.`
}
