import { Database } from 'bun:sqlite'
import { type DocumentStore, serializeDocument } from './store'

/**
 * Owns one database connection. The caller supplies the path and must close the store.
 * Keys are JSON-encoded TEXT to preserve every JS string, including lone surrogates.
 */
export class SQLiteDocumentStore implements DocumentStore {
  private readonly database: Database
  private closed = false

  constructor(path: string) {
    this.database = new Database(path, { create: true, strict: true })
    try {
      this.database.run(`
        CREATE TABLE IF NOT EXISTS documents (
          key TEXT PRIMARY KEY NOT NULL,
          value TEXT NOT NULL
        )
      `)
    } catch (error) {
      this.database.close()
      throw error
    }
  }

  async get<T>(key: string): Promise<T | undefined> {
    this.assertOpen()
    const row = this.database.query<{ value: string }, [string]>(
      'SELECT value FROM documents WHERE key = ?',
    ).get(JSON.stringify(key))
    return row === null ? undefined : JSON.parse(row.value) as T
  }

  async put<T>(key: string, value: T): Promise<void> {
    this.assertOpen()
    const json = serializeDocument(value)
    this.database.query(`
      INSERT INTO documents (key, value) VALUES (?, ?)
      ON CONFLICT (key) DO UPDATE SET value = excluded.value
    `).run(JSON.stringify(key), json)
  }

  async delete(key: string): Promise<void> {
    this.assertOpen()
    this.database.query('DELETE FROM documents WHERE key = ?').run(JSON.stringify(key))
  }

  async list<T>(prefix = ''): Promise<Array<{ key: string; value: T }>> {
    this.assertOpen()
    // A single SELECT captures the snapshot. Filter/sort decoded keys in JS to match memory.
    return this.database.query<{ key: string; value: string }, []>(
      'SELECT key, value FROM documents',
    ).all()
      .map((row) => ({ key: JSON.parse(row.key) as string, json: row.value }))
      .filter(({ key }) => key.startsWith(prefix))
      .sort((a, b) => a.key < b.key ? -1 : a.key > b.key ? 1 : 0)
      .map(({ key, json }) => ({ key, value: JSON.parse(json) as T }))
  }

  /** Idempotent. Every subsequent store operation rejects. */
  close(): void {
    if (this.closed) return
    this.database.close()
    this.closed = true
  }

  private assertOpen(): void {
    if (this.closed) throw new Error('Document store is closed')
  }
}
