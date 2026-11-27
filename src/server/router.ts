import { initTRPC, tracked } from '@trpc/server'
import { z } from 'zod'
import type { CommandManager } from './commands/manager'

const t = initTRPC.context<{ commands: CommandManager }>().create({
  sse: { ping: { enabled: true, intervalMs: 10_000 } },
})
const id = z.string().uuid()
const size = { cols: z.number().int().min(1).max(1000), rows: z.number().int().min(1).max(1000) }

export const appRouter = t.router({
  status: t.procedure.query(() => ({
    name: 'Command Center',
    runtime: 'Bun',
    time: new Date().toISOString(),
  })),
  echo: t.procedure
    .input(z.object({ message: z.string().trim().min(1).max(200) }))
    .mutation(({ input }) => ({ message: input.message })),
  commands: t.router({
    start: t.procedure.input(z.object({
      executable: z.string().min(1),
      args: z.array(z.string()).optional(),
      cwd: z.string().min(1).optional(),
      label: z.string().min(1).optional(),
      cols: size.cols.optional(), rows: size.rows.optional(),
    })).mutation(({ ctx, input }) => ctx.commands.start(input)),
    list: t.procedure.query(({ ctx }) => ctx.commands.list()),
    output: t.procedure.input(z.object({
      id,
      afterSequence: z.number().int().nonnegative().optional(),
      lastEventId: z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().nonnegative()).optional(),
    })).subscription(async function* ({ ctx, input, signal }) {
      for await (const event of ctx.commands.output(input.id, input.lastEventId ?? input.afterSequence ?? 0, signal)) {
        yield tracked(String(event.sequence), event)
      }
    }),
    write: t.procedure.input(z.object({ id, data: z.string().max(64 * 1024) }))
      .mutation(({ ctx, input }) => { ctx.commands.write(input.id, input.data); return { ok: true } }),
    resize: t.procedure.input(z.object({ id, ...size }))
      .mutation(({ ctx, input }) => { ctx.commands.resize(input.id, input.cols, input.rows); return { ok: true } }),
    stop: t.procedure.input(z.object({ id }))
      .mutation(({ ctx, input }) => { ctx.commands.stop(input.id); return { ok: true } }),
  }),
})

export type AppRouter = typeof appRouter
