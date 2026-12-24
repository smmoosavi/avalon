import { expect, test } from 'bun:test'
import { readLaunchOptions } from './cli'

const readPort = (...args: Parameters<typeof readLaunchOptions>) => readLaunchOptions(...args).port

test('uses the production default and allows a development default', () => {
  expect(readPort(3033, [], undefined)).toBe(3033)
  expect(readPort(3000, [], undefined)).toBe(3000)
})

test('command line port overrides the environment', () => {
  expect(readPort(3033, ['--port', '4040'], '5000')).toBe(4040)
  expect(readPort(3033, ['--port=4041'], '5000')).toBe(4041)
  expect(readPort(3033, ['-p', '4042'], '5000')).toBe(4042)
  expect(readPort(3033, [], '5000')).toBe(5000)
  expect(readPort(3033, ['--port', '0'], 'invalid')).toBe(0)
})

test('rejects invalid ports and incomplete or unknown arguments', () => {
  for (const value of ['', '-1', '65536', '3.5', 'abc']) {
    expect(() => readPort(3033, ['--port', value], undefined)).toThrow()
    expect(() => readPort(3033, [], value)).toThrow()
  }
  expect(() => readPort(3033, ['--port'], undefined)).toThrow()
  expect(() => readPort(3033, ['--unknown'], undefined)).toThrow()
})

test('help accepts long and short flags without requiring a valid port', () => {
  expect(readLaunchOptions(3033, ['--help'], 'invalid')).toEqual({ action: 'help' })
  expect(readLaunchOptions(3033, ['-h'], 'invalid')).toEqual({ action: 'help' })
})

test('selects a config directory without changing port precedence', () => {
  expect(readLaunchOptions(3033, ['--config-dir', './custom', '-p', '0'], 'invalid'))
    .toEqual({ action: 'serve', port: 0, configDir: './custom' })
  expect(() => readLaunchOptions(3033, ['--config-dir'], undefined)).toThrow()
  expect(() => readLaunchOptions(3033, ['--config-dir='], undefined)).toThrow('must not be empty')
})

test('version skips launch option validation', () => {
  expect(readLaunchOptions(3033, ['--version', '--config-dir='], 'invalid')).toEqual({ action: 'version' })
})

test('client commands and foreground server share configuration and port selection', () => {
  for (const client of ['tui', 'stop', 'url'] as const) {
    expect(readLaunchOptions(3033, [client, '--config-dir', './demo', '-p', '0']))
      .toEqual({ action: 'serve', client, configDir: './demo', port: 0 })
  }
  expect(readLaunchOptions(3033, ['--tui'])).toEqual(readLaunchOptions(3033, ['tui']))
  expect(readLaunchOptions(3033, ['serve'])).toEqual(readLaunchOptions(3033, []))
  expect(() => readLaunchOptions(3033, ['stop', 'other'])).toThrow()
})
