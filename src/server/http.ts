import { fetchRequestHandler } from '@trpc/server/adapters/fetch'
import { createAssetHandler, type EmbeddedAssets } from './assets'
import { appRouter } from './router'
import { createAccessGuard, protectResponse } from './access'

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
    port: options.port ?? Number(Bun.env.PORT ?? 3000),
    async fetch(request, server) {
      const rejected = access.protect(request, server.url.origin)
      if (rejected) return rejected
      return protectResponse(await handle(request), request)
    },
  })
  return { server, token: access.token }
}

export function startServer(options: ServerOptions = {}) {
  const { server, token } = createServer(options)
  const browserUrl = options.development ? options.development.origin + '/' : server.url.href
  console.log(`Command Center: ${browserUrl}#token=${token}`)
  return server
}
