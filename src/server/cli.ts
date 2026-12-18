import { parseArgs } from 'node:util'

type LaunchOptions = { help: true; port?: never } | { help: false; port: number; configDir?: string }

export function readLaunchOptions(defaultPort = 3033, args = process.argv.slice(2), envPort = Bun.env.PORT): LaunchOptions {
  const { values } = parseArgs({
    args,
    options: {
      port: { type: 'string', short: 'p' },
      help: { type: 'boolean', short: 'h' },
      'config-dir': { type: 'string' },
    },
    strict: true,
    allowPositionals: false,
  })
  if (values.help) return { help: true }
  const value = values.port ?? envPort ?? String(defaultPort)
  if (!/^\d+$/.test(value) || Number(value) > 65535) {
    throw new Error('Port must be an integer between 0 and 65535.')
  }
  if (values['config-dir'] === '') throw new Error('Configuration directory must not be empty.')
  return { help: false, port: Number(value), ...(values['config-dir'] === undefined ? {} : { configDir: values['config-dir'] }) }
}

export function formatHelp(defaultPort = 3033): string {
  return `Usage: avalon [options]

Avalon is a command center for running configured commands and following their live output.

Options:
  -p, --port <number>  Listen on this port (default: ${defaultPort}; 0 selects an available port)
      --config-dir <path>  Configuration directory (replaces the default; must exist)
  -h, --help           Show this help and exit

Environment:
  XDG_CONFIG_HOME     Default config: $XDG_CONFIG_HOME/avalon
                      Fallback: ~/.config/avalon
  PORT                Override the default port; --port takes precedence

The server binds to 127.0.0.1 and prints a token URL for browser access.`
}
