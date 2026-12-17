# JSON document store

<!-- Update when the store API, persistence guarantees, or resource ownership changes. -->

Backend-only storage for small collections (expected below 1,000 documents).
Import from `src/server/document-store`; no server startup or application data
path is configured by this module.

```ts
import {
  type DocumentStore,
  MemoryDocumentStore,
  SQLiteDocumentStore,
} from './src/server/document-store'

const memory: DocumentStore = new MemoryDocumentStore()
await memory.put('settings/editor', { theme: 'light' })
const settings = await memory.get<{ theme: string }>('settings/editor')
const entries = await memory.list<{ theme: string }>('settings/')
await memory.delete('settings/editor')

// Supply an explicit file path (parent directory must already exist).
const persisted = new SQLiteDocumentStore('./documents.sqlite')
try {
  await persisted.put('settings/editor', settings ?? { theme: 'light' })
} finally {
  persisted.close()
}
```

## API and values

```ts
interface DocumentStore {
  get<T>(key: string): Promise<T | undefined>
  put<T>(key: string, value: T): Promise<void>
  delete(key: string): Promise<void>
  list<T>(prefix?: string): Promise<Array<{ key: string; value: T }>>
}
```

`put` replaces the whole value. Missing `get` returns `undefined`; deleting a
missing key succeeds. JSON `null` is a stored value, distinct from a missing key.
`T` is the caller's expectation, without runtime schema validation.

Both implementations serialize with native `JSON.stringify` before changing
storage and deserialize with `JSON.parse` on every read. Inputs and results are
deeply detached; mutations to a supplied object, a returned object, or a list
cannot change stored state. Use JSON-compatible values: null, booleans, finite
numbers, strings, arrays, and objects containing these values.

Native JSON conversion rules apply: undefined/function/symbol object properties
are omitted, such array elements become null, non-finite numbers become null,
and dates and other `toJSON` hooks are serialized using their returned values.
Prototypes and object identity are not preserved. Top-level undefined, functions,
symbols, or hooks returning undefined reject with `TypeError`. Cycles, BigInts,
and throwing serialization hooks reject with their serialization error. A failed
serialization leaves the existing document unchanged and creates no new key.

`list()` and `list('')` return all entries. Other prefixes use case-sensitive,
literal JavaScript `startsWith` semantics: `%`, `_`, and backslash have no special
meaning. Keys can be any JavaScript string, including the empty string. Results
use ascending UTF-16 code unit order (JavaScript's default string sort), without
locale collation or Unicode normalization. This also specifies ordering for
non-ASCII keys, including astral characters.

Each list is a finite, detached snapshot captured when called; subsequent writes
or deletes do not alter it, even before its promise is awaited. Operations return
promises but the current implementations perform their work synchronously. Lists
materialize all rows and sort/filter in memory; there is no scan API, pagination,
index for prefixes, cross-document transaction API, or automatic retention.

## SQLite ownership

`SQLiteDocumentStore` uses Bun's built-in `bun:sqlite`. Its constructor opens or
creates the caller's database file and creates the `documents` table if absent.
Use a dedicated database file owned by this module. The table has a TEXT primary
key and JSON value text. Keys are stored as JSON string literals to preserve all
JavaScript strings through SQLite's UTF-8 binding, including unpaired UTF-16
surrogates. Callers use the original keys through the API. Values are serialized
JSON. Queries are parameterized, and each replacement is one atomic SQLite
upsert committed before `put` resolves. No migrations or external table edits
are supported.

The instance owns its database connection. The caller must call `close()` in
cleanup; closing is synchronous and idempotent. All subsequent operations reject
with `Document store is closed`. Already captured list snapshots remain usable.
Closing one instance does not close other instances using the same file; committed
writes are visible to their subsequent reads. No connection is shared globally.

Use `new SQLiteDocumentStore(':memory:')` for an isolated temporary database;
closing discards it. File-backed documents survive close and reopen. The memory
implementation needs no close method and retains documents until discarded.
Lifecycle is deliberately absent from the generic `DocumentStore` interface.

Run the shared contracts and SQLite persistence/lifecycle tests with
`bun test src/server/document-store`, or run the repository checks with
`pnpm check`.
