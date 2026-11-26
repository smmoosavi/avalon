import { fetchRequestHandler } from '@trpc/server/adapters/fetch'
import { createAssetHandler, type EmbeddedAssets } from './assets'
import { appRouter } from './router'
import { createAccessGuard, protectResponse } from './access'
import { formatHelp, readLaunchOptions } from './cli'

export function createRequestHandler(assets: EmbeddedAssets = {}) {
  const serveAsset = createAssetHandler(assets)
  return (request: Request): Promise<Response> | Response => {
    const { pathname } = new URL(request.url)
    if (pathname === '/api/trpc' || pathname.startsWith('/api/trpc/')) {
      return fetchRequestHandler({
        endpoint: '/api/trpc',
        req: request,
        router: appRouter,
        createContext: () => ({}),
      })
    }
    return serveAsset(request)
  }
}

export const handleRequest = createRequestHandler()

type ServerOptions = {
  port?: number
  assets?: EmbeddedAssets
  development?: { origin: string; token?: string }
}

export function createServer(options: ServerOptions = {}) {
  const access = createAccessGuard(options.development?.token,
    options.development ? [options.development.origin] : undefined)
  const handle = createRequestHandler(options.assets)
  const server = Bun.serve({
    hostname: '127.0.0.1',
    port: options.port ?? Number(Bun.env.PORT ?? (options.development ? 3000 : 3033)),
    async fetch(request, server) {
      const rejected = access.protect(request, server.url.origin)
      if (rejected) return rejected
      return protectResponse(await handle(request), request)
    },
  })
  return { server, token: access.token }
}

export function startServer(options: ServerOptions = {}) {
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
  const { server, token } = createServer({
    ...options,
    port: options.port ?? launch.port,
  })
  const browserUrl = options.development ? options.development.origin + '/' : server.url.href
  console.log(`Command Center: ${browserUrl}#token=${token}`)
  return server
}
