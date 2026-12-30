import path from 'node:path'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    // Mevcut testler açık gazeteyi anlatır; kapalı kip src/lib/siteMode.test.ts'te sınanır.
    env: { PUBLIC_SITE_OPEN: '1' },
    include: ['src/**/*.{test,spec}.ts'],
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      'server-only': path.resolve(__dirname, './vitest.server-only-stub.mjs'),
    },
  },
})
