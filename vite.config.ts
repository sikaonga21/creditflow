import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  // Read PORT from .env so the dev proxy always points at the API server.
  const env = loadEnv(mode, process.cwd(), '');
  const apiPort = env.PORT || '3010';
  return {
    plugins: [react()],
    server: {
      port: 5180,
      strictPort: true,
      proxy: { '/api': `http://127.0.0.1:${apiPort}` },
    },
    build: { chunkSizeWarningLimit: 900 },
  };
});
