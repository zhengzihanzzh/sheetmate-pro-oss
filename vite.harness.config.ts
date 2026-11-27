import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';
export default defineConfig({
  plugins: [react()],
  root: resolve(__dirname, 'harness'),
  base: './',
  publicDir: resolve(__dirname, 'public'),
  build: { outDir: resolve(__dirname, 'harness-dist'), emptyOutDir: true, target: 'chrome110', chunkSizeWarningLimit: 5000 }
});
