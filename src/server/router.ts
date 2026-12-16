import { initTRPC, tracked, TRPCError } from '@trpc/server'
import { type } from 'arktype'
import type { ActiveConfiguration } from './configuration/active'
import { launchDefinition, parseLaunch } from './configuration/definition'
import type { CommandManager } from './commands/manager'

const t = initTRPC.context<{ commands: CommandManager; configuration: ActiveConfiguration }>().create({
  errorFormatter({ shape, error }) {
    if (!(error.cause instanceof SyntaxError)) return shape
    return { ...shape, message: 'Malformed request.', data: { ...shape.data, stack: undefined } }
  },
  sse: { ping: { enabled: true, intervalMs: 10_000 } },
})
const id = type('string.uuid')
const dimension = type.number.divisibleBy(1).atLeast(1).atMost(1000)
const size = { cols: dimension, rows: dimension }
const sequence = type.number.divisibleBy(1).atLeast(0).atMost(Number.MAX_SAFE_INTEGER)

// ArkType diagnostics may include rejected input. Keep launch errors value-free.
const start = type({
  'sudo?': type.unit('askpass'),
  'env?': type({ '[string]': type.string }).narrow(value => !Array.isArray(value)),
  'redact?': type({ 'args?': sequence.array(), 'env?': type.string.array() }).onUndeclaredKey('reject'),
  executable: type.string.atLeastLength(1),
  args: type.string.array().or(type.undefined).optional(),
  cwd: type.string.atLeastLength(1).or(type.undefined).optional(),
  label: type.string.atLeastLength(1).or(type.undefined).optional(),
  cols: size.cols.or(type.undefined).optional(), rows: size.rows.or(type.undefined).optional(),
})

export const appRouter = t.router({
  status: t.procedure.query(() => ({
    name: 'Command Center',
    runtime: 'Bun',
    time: new Date().toISOString(),
  })),
  echo: t.procedure
    .input(type({ message: type.string.pipe(value => value.trim()).pipe(type.string.atLeastLength(1).atMostLength(200)) }).onUndeclaredKey('delete'))
    .mutation(({ input }) => ({ message: input.message })),
  definitions: t.router({
    list: t.procedure.query(({ ctx }) => ctx.configuration.current),
    reload: t.procedure.mutation(({ ctx }) => ctx.configuration.reload()),
    launch: t.procedure.input(parseLaunch).mutation(({ ctx, input }) =>
      launchDefinition(ctx.configuration.current, ctx.commands, input)),
  }),
  commands: t.router({
    start: t.procedure.input((value: unknown) => {
      if (!start.allows(value)) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid command request.' })
      return value
    }).mutation(({ ctx, input }) => ctx.commands.start(input)),
    list: t.procedure.query(({ ctx }) => ctx.commands.list()),
    output: t.procedure.input(type({
      id,
      afterSequence: sequence.or(type.undefined).optional(),
      lastEventId: type.string.matching(/^\d+$/).pipe(Number).pipe(sequence).or(type.undefined).optional(),
    }).onUndeclaredKey('delete')).subscription(async function* ({ ctx, input, signal }) {
      for await (const event of ctx.commands.output(input.id, input.lastEventId ?? input.afterSequence ?? 0, signal)) {
        yield tracked(String(event.sequence), event)
      }
    }),
    write: t.procedure.input(type({ id, data: type.string.atMostLength(64 * 1024) }).onUndeclaredKey('delete'))
      .mutation(({ ctx, input }) => { ctx.commands.write(input.id, input.data); return { ok: true } }),
    resize: t.procedure.input(type({ id, ...size }).onUndeclaredKey('delete'))
      .mutation(({ ctx, input }) => { ctx.commands.resize(input.id, input.cols, input.rows); return { ok: true } }),
    stop: t.procedure.input(type({ id }).onUndeclaredKey('delete'))
      .mutation(({ ctx, input }) => { ctx.commands.stop(input.id); return { ok: true } }),
  }),
})

export type AppRouter = typeof appRouter
