import { buildVersion } from './scripts/version.ts'
import { storybookTest } from '@storybook/addon-vitest/vitest-plugin'
import { playwright } from '@vitest/browser-playwright'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react()],
  define: { 'import.meta.env.AVALON_VERSION': JSON.stringify(buildVersion()) },
  optimizeDeps: { include: ['@forminator/react-wire', 'storybook/actions', 'arktype'] },
  test: {
    projects: [
      {
        extends: true,
        plugins: [storybookTest({ configDir: './.storybook' })],
        test: {
          name: 'storybook',
          browser: {
            enabled: true,
            headless: true,
            screenshotDirectory: './test-results',
            provider: playwright(),
            instances: [{ browser: 'chromium' }],
          },
        },
      },
    ],
  },
})
