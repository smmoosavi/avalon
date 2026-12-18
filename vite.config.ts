import { buildVersion } from './scripts/version.ts'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  define: { 'import.meta.env.AVALON_VERSION': JSON.stringify(process.env.AVALON_BUILD_VERSION ?? buildVersion()) },
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': {
        target: `http://127.0.0.1:${process.env.PORT ?? loadEnv(mode, process.cwd(), 'PORT').PORT ?? 3000}`,
        changeOrigin: true,
      },
    },
  },
}))
