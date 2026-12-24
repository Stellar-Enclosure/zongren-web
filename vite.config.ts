import react from '@vitejs/plugin-react'
import { defineStellarViteConfig } from '@stellar-enclosure/stellar-enclosure-web-shared/vite-plugin'
import { defineConfig, mergeConfig } from 'vitest/config'

const baseConfig = defineStellarViteConfig({
  appCode: 'zongren',
  port: 18152,
  reactPlugin: react(),
  setupFiles: './src/test/setup.ts',
})

export default defineConfig((env) =>
  mergeConfig(baseConfig(env), {
    test: {
      testTimeout: 30_000,
      hookTimeout: 30_000,
      server: {
        deps: {
          inline: ['@stellar-enclosure/stellar-enclosure-web-shared'],
        },
      },
    },
  }),
)
