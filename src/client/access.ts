const TOKEN_KEY = 'command-center.access-token'
const validToken = (value: string | null): value is string => value !== null && /^[a-f0-9]{64}$/.test(value)

export function loadAccessToken(
  location: { hash: string; pathname: string; search: string },
  storage: Pick<Storage, 'getItem' | 'setItem'>,
  replace: (url: string) => void,
): string | null {
  const fragment = new URLSearchParams(location.hash.slice(1))
  const supplied = fragment.get('token')
  if (supplied !== null) {
    fragment.delete('token')
    replace(location.pathname + location.search + (fragment.size ? `#${fragment}` : ''))
    if (!validToken(supplied)) return null
    try { storage.setItem(TOKEN_KEY, supplied) } catch { /* Keep access in memory if storage is blocked. */ }
    return supplied
  }
  try {
    const stored = storage.getItem(TOKEN_KEY)
    return validToken(stored) ? stored : null
  } catch {
    return null
  }
}
