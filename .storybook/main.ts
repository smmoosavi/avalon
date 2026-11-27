import type { StorybookConfig } from '@storybook/react-vite'

const config: StorybookConfig = {
  framework: '@storybook/react-vite',
  stories: ['../src/{client,shared}/**/*.stories.@(ts|tsx)'],
  addons: ['@storybook/addon-vitest'],
  core: { disableTelemetry: true },
  viteFinal(config) {
    // Reuse Vite's React tooling without forwarding story requests to the app API.
    return { ...config, server: { ...config.server, proxy: {} } }
  },
}

export default config
