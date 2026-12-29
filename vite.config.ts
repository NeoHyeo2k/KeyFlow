import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

/**
 * Monaco uses its own embedded DOMPurify, which overrides in package.json cannot reach;
 * this swaps in the patched npm version. Once Monaco embeds >= 3.5.0, remove this together with the overrides.
 */
const patchedDompurify = () => ({
  name: 'keyflow:patched-dompurify',
  enforce: 'pre' as const,
  resolveId: (id: string) => (id === './dompurify/dompurify.js' ? fileURLToPath(import.meta.resolve('dompurify')) : null),
})

export default defineConfig({
  base: process.env.KEYFLOW_PAGES === 'true' ? '/KeyFlow/' : '/',
  plugins: [patchedDompurify(), react(), tailwindcss()],
  optimizeDeps: { rolldownOptions: { plugins: [patchedDompurify()] } },
  // Monaco is large; it is imported piecemeal and split into its own chunk
  build: { chunkSizeWarningLimit: 4000 },
  test: { include: ['tests/**/*.test.ts'] },
})
