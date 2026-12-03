import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { buildVersionPlugin } from '@cloistr/vite-config'

export default defineConfig({
  plugins: [react(), buildVersionPlugin()],
  resolve: {
    dedupe: ['react', 'react-dom', '@cloistr/auth'],
  },
  server: {
    proxy: {
      '/api': {
        target: 'https://discover.cloistr.xyz',
        changeOrigin: true,
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test-setup.ts'],
    // Load @cloistr/ui through vite so a test's vi.mock('@cloistr/auth') also
    // reaches the hooks inside it (useWriteGate reads useNostrAuth).
    server: { deps: { inline: [/@cloistr\/ui/] } },
  },
})
