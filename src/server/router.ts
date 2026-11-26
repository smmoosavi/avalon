import { initTRPC } from '@trpc/server'
import { z } from 'zod'

const t = initTRPC.create()

export const appRouter = t.router({
  status: t.procedure.query(() => ({
    name: 'Command Center',
    runtime: 'Bun',
    time: new Date().toISOString(),
  })),
  echo: t.procedure
    .input(z.object({ message: z.string().trim().min(1).max(200) }))
    .mutation(({ input }) => ({ message: input.message })),
})

export type AppRouter = typeof appRouter
