import { fetchRequestHandler } from '@trpc/server/adapters/fetch'
import { createAssetHandler, type EmbeddedAssets } from './assets'
import { appRouter } from './router'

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

export function startServer(options: { port?: number; assets?: EmbeddedAssets } = {}) {
  const server = Bun.serve({
    hostname: '127.0.0.1',
    port: options.port ?? Number(Bun.env.PORT ?? 3000),
    fetch: createRequestHandler(options.assets),
  })
  console.log(`Command Center listening on ${server.url}`)
  return server
}
