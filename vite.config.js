import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2019',
    cssTarget: 'chrome87',
  },
  server: {
    port: 5173,
  },
});
