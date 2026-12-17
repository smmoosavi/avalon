import type { Run } from '../ApiProvider'

export function runStatus(run: Run) {
  if (run.status === 'failed') return run.error ?? 'Failed'
  if (run.status === 'exited') return run.signal !== null ? `Signal ${run.signal}` : `Exit code ${run.exitCode}`
  return run.status === 'stopping' ? 'Stopping' : 'Running'
}
