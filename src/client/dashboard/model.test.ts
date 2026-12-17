import { expect, test } from 'bun:test'
import { join } from 'node:path'
import { ActiveConfiguration } from '../../server/configuration/active'
import { dashboardModel } from './model'

test('the example dashboard resolves local and external commands', async () => {
  const directory = join(import.meta.dir, '../../../fixtures/main')
  const configuration = new ActiveConfiguration({ directory, explicit: true })
  expect(await configuration.reload()).toMatchObject({ ok: true })

  const { projects } = dashboardModel(configuration.current)
  const { viewers } = projects[0].layouts[0]
  expect(viewers).toMatchObject([
    { definition: { projectId: 'local' }, command: expect.any(Object) },
    { definition: { projectId: 'other' }, command: expect.any(Object) },
  ])
})
