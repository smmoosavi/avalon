import { spawnSync, sleep } from 'bun'
import process from 'node:process'

function liveProcessGroups(sessionId: number): Set<number> {
  const result = spawnSync(['ps', '-eo', 'pgid=,sid=,stat='], { env: process.env })
  if (result.exitCode !== 0) throw new Error('Could not inspect command process groups with ps.')
  const groups = new Set<number>()
  for (const line of result.stdout.toString().trim().split('\n')) {
    const [group, session, state] = line.trim().split(/\s+/)
    if (Number(session) === sessionId && Number(group) > 0 && !state?.startsWith('Z')) groups.add(Number(group))
  }
  return groups
}

export function hasLiveProcessSession(sessionId: number): boolean {
  return liveProcessGroups(sessionId).size > 0
}

/** Interactive shell jobs have separate groups but share the PTY child's session ID. */
export function signalProcessSession(sessionId: number, signal: NodeJS.Signals): boolean {
  const groups = liveProcessGroups(sessionId)
  for (const group of groups) {
    try { process.kill(-group, signal) } catch (error) {
      // The group may have exited between the snapshot and the signal.
      if ((error as NodeJS.ErrnoException).code !== 'ESRCH') throw error
    }
  }
  return groups.size > 0
}

/** Rescan after killing: a job may have forked into a new group during the previous snapshot. */
export async function killProcessSession(sessionId: number): Promise<void> {
  while (signalProcessSession(sessionId, 'SIGKILL')) await sleep(10)
}
