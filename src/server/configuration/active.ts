import type { DiscoveredConfiguration } from '../../shared/command-configuration'
import { TRPCError } from '@trpc/server'
import { discoverConfiguration, type ConfigurationDirectory } from './discovery'

type Snapshot = DiscoveredConfiguration & { revision: string }

function freezeTree(value: unknown) {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return
  for (const child of Object.values(value)) freezeTree(child)
  Object.freeze(value)
}

export class ActiveConfiguration {
  private selection: ConfigurationDirectory
  private snapshot?: Snapshot
  private loading = false

  constructor(selection: ConfigurationDirectory) {
    this.selection = { ...selection }
  }

  get current(): Snapshot {
    if (!this.snapshot) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'Configuration has not loaded.' })
    return this.snapshot
  }

  async reload() {
    if (this.loading) throw new TRPCError({ code: 'CONFLICT', message: 'Reload is already in progress.' })
    this.loading = true
    try {
      const result = await discoverConfiguration(this.selection)
      if (!result.ok) return result
      const snapshot = { ...result.value, revision: crypto.randomUUID() }
      freezeTree(snapshot)
      this.snapshot = snapshot
      return { ok: true as const, revision: snapshot.revision }
    } finally {
      this.loading = false
    }
  }
}
