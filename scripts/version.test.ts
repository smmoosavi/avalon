import { expect, test } from 'bun:test'
import { execFileSync } from 'node:child_process'
import { buildVersion } from './version'

const tag = { GITHUB_ACTIONS: 'true', GITHUB_REF_TYPE: 'tag', GITHUB_REF_NAME: 'v1.2.3-rc.1' }

test('GitHub Actions tag builds keep the exact tag name', () => {
  expect(buildVersion(tag)).toBe('v1.2.3-rc.1')
  expect(buildVersion({ ...tag, GITHUB_REF_NAME: '1.2.3' })).toBe('1.2.3')
})

test('all other builds identify the checked-out commit', () => {
  const hash = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim()
  for (const env of [{}, { ...tag, GITHUB_ACTIONS: 'false' }, { ...tag, GITHUB_REF_TYPE: 'branch' },
    { ...tag, GITHUB_REF_NAME: '' }]) {
    expect(buildVersion(env)).toBe(`dev-${hash}`)
  }
})
