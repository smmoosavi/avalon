import { fetchRequestHandler } from '@trpc/server/adapters/fetch'
import { appRouter } from './router'

export function handleRequest(request: Request): Promise<Response> | Response {
  const { pathname } = new URL(request.url)

  if (pathname === '/api/trpc' || pathname.startsWith('/api/trpc/')) {
    return fetchRequestHandler({
      endpoint: '/api/trpc',
      req: request,
      router: appRouter,
      createContext: () => ({}),
    })
  }

  return new Response('Not found', { status: 404 })
}

export function startServer(options: { port?: number } = {}) {
  const server = Bun.serve({
    hostname: '127.0.0.1',
    port: options.port ?? Number(Bun.env.PORT ?? 3000),
    fetch: handleRequest,
  })
  console.log(`Command Center listening on ${server.url}`)
  return server
}
