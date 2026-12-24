import { fetchRequestHandler } from '@trpc/server/adapters/fetch'
import { createAssetHandler, type EmbeddedAssets } from './assets'
import { appRouter } from './router'
import { createAccessGuard, protectResponse } from './access'
import { formatHelp, readLaunchOptions } from './cli'
import { ActiveConfiguration } from './configuration/active'
import { formatDiscoveryDiagnostic, selectConfigurationDirectory } from './configuration/discovery'
import { attach, contact, publish, sessionPath } from './session'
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

export async function startServer(version: string, options: ServerOptions = {}) {
  const defaultPort = options.development ? 3000 : 3033
  let launch: ReturnType<typeof readLaunchOptions>
  try {
    launch = readLaunchOptions(defaultPort)
  } catch (error) {
    console.error(`Error: ${error instanceof Error ? error.message : 'Invalid command-line arguments.'}`)
    console.error("Run 'avalon --help' for usage.")
    process.exitCode = 1
    return
  }
  if (launch.action !== 'serve') {
    console.log(launch.action === 'help' ? formatHelp(defaultPort) : version)
    return
  }
  try {
    const port = options.port ?? launch.port
    const selection = selectConfigurationDirectory(launch.configDir)
    const path = await sessionPath(selection.directory, port)
    if (launch.client === 'tui') {
      if (!process.stdin.isTTY || !process.stdout.isTTY) throw new Error('tui requires an interactive terminal.')
      const session = await attach(path, port, launch.configDir)
      const { startTui } = await import('../tui/start')
      await startTui(session)
      return
    }
    if (launch.client) {
      const session = await contact(path, launch.client === 'stop' ? 'stop' : 'info')
      if (!session) throw new Error('No Avalon server running for this configuration and port.')
      console.log(launch.client === 'stop' ? 'Avalon stopped.' : session.url + '#token=' + session.token)
      return
    }
    const configuration = options.configuration ?? new ActiveConfiguration(selection)
    const loaded = await configuration.reload()
    if (!loaded.ok) {
      for (const error of loaded.errors) console.error(`Error: ${formatDiscoveryDiagnostic(error)}`)
      process.exitCode = 1
      return
    }
    const instance = createServer({ ...options, configuration, port })
    const { server, token } = instance
    let listener: Awaited<ReturnType<typeof publish>> | undefined
    const stop = async () => {
      process.off('SIGINT', stop)
      process.off('SIGTERM', stop)
      listener?.close()
      await instance.close()
    }
    try {
      listener = await publish(path, { url: server.url.href, token }, stop)
    } catch (error) {
      await instance.close()
      throw error
    }
    process.on('SIGINT', stop)
    process.on('SIGTERM', stop)
    const browserUrl = options.development ? options.development.origin + '/' : server.url.href
    console.log(`Avalon: ${browserUrl}#token=${token}`)
    return server
  } catch (error) {
    console.error('Error:', error instanceof Error ? error.message : 'Avalon startup failed')
    process.exitCode = 1
  }
}
