import { useMutation } from '@tanstack/react-query'
import { useLayoutEffect, useRef, useState } from 'react'
import type { DefinitionIdentity } from '../../shared/command-configuration'
import type { Defer } from '../../shared/defer'
import type { TerminalOutputSource, TerminalViewFns } from '../../shared/live-terminal'
import { useApi, type Run } from '../ApiProvider'
import { useAccessErrorHandler } from '../AccessControl'
import { useDashboardData } from './DashboardData'
import { useRuns } from './RunData'

function conflict(error: unknown) {
  return error instanceof Error && 'data' in error && (error.data as { code?: string } | null)?.code === 'CONFLICT'
}

export function useCommandActions(definition: DefinitionIdentity, requiresInputs: boolean,
  latest?: Run, source?: TerminalOutputSource) {
  const { definitions } = useApi()
  const { model, stale, markStale } = useDashboardData()
  const revision = model!.revision
  const { launched } = useRuns()
  const launch = useMutation({
    mutationFn: (request: { definition: DefinitionIdentity; revision: string }) => definitions.launch({ ...request, inputs: {} }),
    networkMode: 'always',
    retry: false,
    onSuccess: ({ id }, request) => launched(id, request.definition),
    onError: (error, request) => {
      if (conflict(error)) markStale(request.revision)
    },
  })
  const checkAccess = useAccessErrorHandler()
  const [launching, setLaunching] = useState(false)
  const [failure, setFailure] = useState<{ revision: string; error: Error }>()
  const [prompt, setPrompt] = useState<{ revision: string; completion?: Defer<void> }>()
  const active = useRef<typeof prompt>(undefined)
  useLayoutEffect(() => {
    return () => {
      active.current?.completion?.reject(new Error('Launch cancelled.'))
      active.current = undefined
    }
  }, [revision, stale])

  const stopFor = useStopRun()
  const canRun = !stale && !launch.isPending && !launching

  const { submit, pending } = useSubmit()

  // Launch directly so neither request variables nor raw failures enter the mutation cache.
  async function launchWithInputs(inputs: Record<string, string>) {
    setLaunching(true)
    setFailure(undefined)
    try {
      const { id } = await definitions.launch({ definition, revision, inputs })
      launched(id, definition)
    } catch (cause) {
      checkAccess(cause)
      const error = new Error('Could not launch command.')
      if (conflict(cause)) markStale(revision)
      else setFailure({ revision, error })
      throw error
    } finally {
      setLaunching(false)
    }
  }

  function run(completion?: Defer<void>) {
    if (!requiresInputs) return submit(canRun, () => launch.mutateAsync({ definition, revision }), completion)
    if (!canRun || active.current || pending.current) {
      completion?.reject(new Error('Action unavailable.'))
      return
    }
    active.current = { revision, completion }
    setPrompt(active.current)
  }

  function closePrompt(inputs?: Record<string, string>) {
    if (!prompt || prompt !== active.current) return
    active.current = undefined
    setPrompt(undefined)
    if (inputs) submit(canRun, () => launchWithInputs(inputs), prompt.completion)
    else prompt.completion?.reject(new Error('Launch cancelled.'))
  }

  const current = stopFor(latest, source)
  const fns: TerminalViewFns = {
    run,
    stop: current.stop,
    write: (_, completion) => completion?.reject(new Error('Input is unavailable.')),
  }

  return {
    fns, canRun, stopFor, canStop: current.canStop,
    prompt: !stale && prompt?.revision === revision ? {
      cancel: () => closePrompt(),
      submit: (inputs: Record<string, string>) => closePrompt(inputs),
    } : null,
    launchError: requiresInputs ? (failure?.revision === revision ? failure.error : null)
      : launch.variables?.revision === revision && !conflict(launch.error) ? launch.error : null,
    stopError: current.stopError,
  }
}

function useSubmit() {
  // Wire requests may arrive twice before React renders the disabled button.
  const pending = useRef(false)
  function submit(enabled: boolean, request: () => Promise<unknown>, completion?: Defer<void>) {
    if (!enabled || pending.current) {
      completion?.reject(new Error('Action unavailable.'))
      return
    }
    pending.current = true
    void request().then(() => completion?.resolve(), error => completion?.reject(error))
      .finally(() => { pending.current = false })
  }
  return { submit, pending }
}

export function useStopRun() {
  const { commands } = useApi()
  const { stopping } = useRuns()
  const { submit } = useSubmit()
  const stop = useMutation({
    mutationFn: (id: string) => commands.stop({ id }),
    networkMode: 'always',
    retry: false,
    onSuccess: (_, id) => stopping(id),
  })
  function stopFor(run?: Run, output?: TerminalOutputSource) {
    const canStop = run?.status === 'running' && output?.getSnapshot().state !== 'completed' && !stop.isPending
    return {
      canStop,
      stopError: stop.variables === run?.id ? stop.error : null,
      stop: (completion?: Defer<void>) => submit(canStop, () => stop.mutateAsync(run!.id), completion),
    }
  }
  return stopFor
}

export type StopForRun = ReturnType<typeof useStopRun>
