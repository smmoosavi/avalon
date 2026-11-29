import { documentStoreContract } from './contract'
import { MemoryDocumentStore } from './memory'

documentStoreContract('MemoryDocumentStore', () => ({ store: new MemoryDocumentStore() }))
