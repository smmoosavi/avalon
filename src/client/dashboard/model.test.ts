import { expect, test } from 'bun:test'
import { join } from 'node:path'
import { ActiveConfiguration } from '../../server/configuration/active'
import { dashboardModel } from './model'

test('the example dashboard resolves local and external commands', async () => {
  const directory = join(import.meta.dir, '../../../fixtures/main')
  const configuration = new ActiveConfiguration({ directory, explicit: true })
  expect(await configuration.reload()).toMatchObject({ ok: true })

  const { projects } = dashboardModel(configuration.current)
  expect(projects.find(project => project.id === 'tools')?.layouts[0].viewers).toMatchObject([
    { definition: { projectId: 'tools', commandId: 'status' }, command: expect.any(Object) },
    { definition: { projectId: 'tools', commandId: 'heartbeat' }, command: expect.any(Object) },
    {
      definition: { projectId: 'tools', commandId: 'root-check' },
      command: { sudo: true, run: { executable: './scripts/check-root-access' } },
    },
    {
      definition: { projectId: 'tools', commandId: 'polkit-check' },
      command: { root: true, run: { executable: 'id', args: ['-u'] } },
    },
  ])

  const { layout, viewers } = projects.find(project => project.id === 'local')!.layouts[0]
  expect(layout).toMatchObject({
    type: 'stack', options: { direction: 'vertical' },
    items: [
      { content: { type: 'stack', options: { direction: 'horizontal' } } },
      { content: {
        type: 'tabs', options: { orientation: 'vertical' },
        items: [
          { content: { type: 'stack', options: { direction: 'vertical' } } },
          { content: { type: 'stack', options: { direction: 'horizontal' } } },
          { content: { type: 'grid', options: { columns: ['1fr', '1fr'], rows: ['1fr', '1fr'] } } },
        ],
      } },
    ],
  })
  expect(viewers).toHaveLength(10)
  expect(viewers.map(({ id, definition }) => [id, definition.projectId, definition.commandId])).toEqual([
    ['local-greeting', 'local', 'hello'],
    ['external-greeting', 'other', 'hello'],
    ['top', 'local', 'long'],
    ['bottom', 'local', 'check-code'],
    ['left', 'local', 'hello'],
    ['right', 'other', 'hello'],
    ['top-left', 'local', 'hello'],
    ['top-right', 'other', 'hello'],
    ['bottom-left', 'other', 'hello'],
    ['bottom-right', 'local', 'hello'],
  ])
  expect(viewers.find(viewer => viewer.id === 'bottom')).toMatchObject({
    definition: { projectId: 'local', commandId: 'check-code' },
    command: { inputs: { account: { secret: false }, code: { secret: true } } },
  })
  expect(new Set(viewers.map(viewer => viewer.definition.projectId))).toEqual(new Set(['local', 'other']))
  for (const viewer of viewers) expect(viewer.command).not.toBeNull()
})
