import { loadEnv } from 'vite'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { egonFaviconPlugin } from '@stellar-enclosure/stellar-enclosure-web-shared/vite-plugin'

export default defineConfig(({ mode }) => {
  const envBase = loadEnv(mode, process.cwd(), 'VITE_').VITE_BASE_PATH
  const configuredBase = process.env.VITE_BASE_PATH || envBase || '/zongren/'
  if (
    !configuredBase.startsWith('/') ||
    configuredBase.startsWith('//') ||
    /[\\?#%]/.test(configuredBase) ||
    /\/{2,}/.test(configuredBase) ||
    configuredBase.split('/').some((segment) => segment === '.' || segment === '..')
  ) {
    throw new Error('Invalid VITE_BASE_PATH')
  }
  const basePath = configuredBase === '/' ? '/' : configuredBase.replace(/\/?$/, '/')

  return {
    base: basePath,
    plugins: [react(), egonFaviconPlugin()],
    resolve: {
      dedupe: ['react', 'react-dom', 'antd', 'react-router-dom', '@ant-design/icons'],
    },
    server: {
      host: '127.0.0.1',
      port: 18152,
      strictPort: true,
    },
    build: {
      sourcemap: false,
      chunkSizeWarningLimit: 900,
    },
    test: {
      environment: 'jsdom',
      fileParallelism: false,
      setupFiles: './src/test/setup.ts',
      exclude: ['node_modules/**', 'dist/**'],
    },
  }
})
