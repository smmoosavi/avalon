export type EmbeddedAssets = Record<string, { content: string; type: string }>

export function createAssetHandler(assets: EmbeddedAssets) {
  const decoded = new Map(Object.entries(assets).map(([path, asset]) => [path, {
    body: Buffer.from(asset.content, 'base64'),
    type: asset.type,
  }]))

  return (request: Request): Response => {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } })
    }
    const { pathname } = new URL(request.url)
    const asset = decoded.get(pathname === '/' ? '/index.html' : pathname)
    if (!asset) return new Response('Not found', { status: 404 })
    return new Response(request.method === 'HEAD' ? null : asset.body, {
      headers: {
        'Content-Type': asset.type,
        'Cache-Control': pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  }
}
