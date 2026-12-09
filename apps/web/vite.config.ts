import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// The SPA talks to the API through same-origin /api requests. In development Vite
// proxies them to the Express server so cookies and CSRF behave exactly as they do
// on Vercel, where /api is routed to the serverless function.
export default defineConfig({
  plugins: [react()],
  server: {
    port: Number(process.env.WEB_PORT ?? 5173),
    strictPort: true,
    proxy: {
      '/api': { target: 'http://localhost:' + (process.env.PORT ?? '4000'), xfwd: true },
    },
  },
  preview: { port: 4173, strictPort: true },
  build: {
    outDir: 'dist',
    sourcemap: true,
    target: 'es2022',
  },
  test: {
    name: 'web',
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['./src/test/setup.ts'],
    css: false,
  },
});
