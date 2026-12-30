import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Em desenvolvimento e no preview, /api vai para o proxy do TMDB (porta 3004).
const proxy = { '/api': { target: 'http://127.0.0.1:3004', changeOrigin: false } };

export default defineConfig({
  plugins: [react()],
  server: { proxy },
  preview: { proxy },
});
