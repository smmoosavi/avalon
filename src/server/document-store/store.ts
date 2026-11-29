/** JSON round-trip values; T describes the caller's expected shape, without validation. */
export interface DocumentStore {
  get<T>(key: string): Promise<T | undefined>
  put<T>(key: string, value: T): Promise<void>
  delete(key: string): Promise<void>
  /** Finite, detached snapshot; literal prefix; ascending UTF-16 code unit key order. */
  list<T>(prefix?: string): Promise<Array<{ key: string; value: T }>>
}

/** Native JSON semantics, rejecting values that do not produce a JSON document. */
export function serializeDocument(value: unknown): string {
  const json = JSON.stringify(value)
  if (json === undefined) throw new TypeError('Document must serialize to a JSON value')
  return json
}
