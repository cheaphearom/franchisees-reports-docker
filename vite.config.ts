import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: {
    // In development the API runs on its own Node server (npm run dev:api); in Docker, server/main.ts serves both.
    proxy: { '/api': 'http://localhost:8787' },
  },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
} as never);
