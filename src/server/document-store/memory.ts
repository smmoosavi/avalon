import { type DocumentStore, serializeDocument } from './store'

/** Stores serialized JSON, so neither writes nor reads expose stored references. */
export class MemoryDocumentStore implements DocumentStore {
  private readonly documents = new Map<string, string>()

  async get<T>(key: string): Promise<T | undefined> {
    const json = this.documents.get(key)
    return json === undefined ? undefined : JSON.parse(json) as T
  }

  async put<T>(key: string, value: T): Promise<void> {
    const json = serializeDocument(value)
    this.documents.set(key, json)
  }

  async delete(key: string): Promise<void> {
    this.documents.delete(key)
  }

  async list<T>(prefix = ''): Promise<Array<{ key: string; value: T }>> {
    return [...this.documents.keys()]
      .filter((key) => key.startsWith(prefix))
      .sort()
      .map((key) => ({ key, value: JSON.parse(this.documents.get(key)!) as T }))
  }
}
