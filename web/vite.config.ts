import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 5174, proxy: { '/api': process.env.API_URL ?? 'http://127.0.0.1:3002' } },
  // The charts are most of the weight, so they load apart from the sign-in page.
  build: { chunkSizeWarningLimit: 700 },
});
