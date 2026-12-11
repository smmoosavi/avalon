import type { Defer } from '../defer'
import type { TerminalViewFns } from './live-terminal-wire'

type AssertFalse<T extends false> = T

// Handler implementations must accept calls without a completion and any string.
export type RejectRequiredRunCompletion = AssertFalse<
  { run(completion: Defer<void>): void } extends Pick<TerminalViewFns, 'run'> ? true : false
>
export type RejectRequiredStopCompletion = AssertFalse<
  { stop(completion: Defer<void>): void } extends Pick<TerminalViewFns, 'stop'> ? true : false
>
export type RejectRequiredWriteCompletion = AssertFalse<
  { write(data: string, completion: Defer<void>): void } extends Pick<TerminalViewFns, 'write'> ? true : false
>
export type RejectNarrowWriteInput = AssertFalse<
  { write(data: 'only-this', completion?: Defer<void>): void } extends Pick<TerminalViewFns, 'write'> ? true : false
>
