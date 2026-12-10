import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';
import { localApi } from './server/localApi';
import pkg from './package.json';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), localApi()],
  // Version shown in Réglages and compared with the published one for updates.
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  // Same address in development and in the installed version: the data live in the browser
  // per address, so keeping 5173 everywhere keeps the same data.
  server: { port: 5173, strictPort: true },
  preview: { port: 5173, strictPort: true },
  optimizeDeps: {
    exclude: ['lucide-react'],
  },
});
