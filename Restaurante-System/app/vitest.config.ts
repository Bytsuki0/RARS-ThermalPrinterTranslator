import { defineConfig } from 'vitest/config'

// The tests run in plain Node and do not need the Worker's runtime.
export default defineConfig({ test: { include: ['tests/**/*.test.ts'] } })
