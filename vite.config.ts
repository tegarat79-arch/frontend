import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { raviApi } from './server/raviApi.ts'

export default defineConfig({
  plugins: [react(), raviApi()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
    // The sandbox serves the app through a proxied preview host, so the dev
    // server must accept that Host header and embed in its iframe.
    allowedHosts: true,
    headers: { 'X-Frame-Options': 'ALLOWALL' },
  },
  preview: {
    host: '0.0.0.0',
    port: 4173,
    strictPort: true,
    allowedHosts: true,
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
  },
})
