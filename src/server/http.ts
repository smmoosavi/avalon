import { fetchRequestHandler } from '@trpc/server/adapters/fetch'
import { createAssetHandler, type EmbeddedAssets } from './assets'
import { appRouter } from './router'
import { createAccessGuard, protectResponse } from './access'
import { formatHelp, readLaunchOptions } from './cli'
import { ActiveConfiguration } from './configuration/active'
import { formatDiscoveryDiagnostic, selectConfigurationDirectory } from './configuration/discovery'
import { CommandManager } from './commands/manager'
import type { OutputStore } from './commands/output-store'

export function createRequestHandler(assets: EmbeddedAssets = {}, commands = new CommandManager(),
  configuration = new ActiveConfiguration(selectConfigurationDirectory())) {
  const serveAsset = createAssetHandler(assets)
  return (request: Request): Promise<Response> | Response => {
    const { pathname } = new URL(request.url)
    if (pathname === '/api/trpc' || pathname.startsWith('/api/trpc/')) {
      return fetchRequestHandler({
        endpoint: '/api/trpc',
        req: request,
        router: appRouter,
        createContext: () => ({ commands, configuration }),
      })
    }
    return serveAsset(request)
  }
}

export const handleRequest = createRequestHandler()

type ServerOptions = {
  configuration?: ActiveConfiguration
  port?: number
  assets?: EmbeddedAssets
  outputStore?: OutputStore
  development?: { origin: string; token?: string }
}

export function createServer(options: ServerOptions = {}) {
  const access = createAccessGuard(options.development?.token,
    options.development ? [options.development.origin] : undefined)
  const commands = new CommandManager(options.outputStore)
  const handle = createRequestHandler(options.assets, commands, options.configuration)
  const server = Bun.serve({
    hostname: '127.0.0.1',
    idleTimeout: 0,
    port: options.port ?? Number(Bun.env.PORT ?? (options.development ? 3000 : 3033)),
    async fetch(request, server) {
      const rejected = access.protect(request, server.url.origin)
      if (rejected) return rejected
      return protectResponse(await handle(request), request)
    },
  })
  return {
    server, token: access.token, commands,
    async close() {
      await server.stop(true)
      await commands.close()
    },
  }
}

export async function startServer(options: ServerOptions = {}) {
  const defaultPort = options.development ? 3000 : 3033
  let launch: ReturnType<typeof readLaunchOptions>
  try {
    launch = readLaunchOptions(defaultPort)
  } catch (error) {
    console.error(`Error: ${error instanceof Error ? error.message : 'Invalid command-line arguments.'}`)
    console.error("Run 'command-center --help' for usage.")
    process.exitCode = 1
    return
  }
  if (launch.help) {
    console.log(formatHelp(defaultPort))
    return
  }
  const configuration = options.configuration ?? new ActiveConfiguration(selectConfigurationDirectory(launch.configDir))
  const loaded = await configuration.reload()
  if (!loaded.ok) {
    for (const error of loaded.errors) console.error(`Error: ${formatDiscoveryDiagnostic(error)}`)
    process.exitCode = 1
    return
  }
  const instance = createServer({
    ...options, configuration,
    port: options.port ?? launch.port,
  })
  const { server, token } = instance
  const stop = () => {
    process.off('SIGINT', stop)
    process.off('SIGTERM', stop)
    void instance.close().catch((error: unknown) => { console.error(error); process.exitCode = 1 })
  }
  process.on('SIGINT', stop)
  process.on('SIGTERM', stop)
  const browserUrl = options.development ? options.development.origin + '/' : server.url.href
  console.log(`Command Center: ${browserUrl}#token=${token}`)
  return server
}
