import path from 'node:path'
import { defineConfig } from 'vitest/config'

const root = path.resolve(__dirname, '../..')
export default defineConfig({
  root,
  test: { environment: 'node', include: ['scripts/reels-onizleme/*.test.ts'] },
  resolve: { alias: { '@': path.join(root, 'src'), 'server-only': path.join(root, 'vitest.server-only-stub.mjs') } },
})
