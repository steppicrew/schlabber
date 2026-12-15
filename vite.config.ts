/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// Relative base: the same dist/ runs on Netlify and inside the Android app (Capacitor).
// The build must pass the strict CSP in public/_headers: no inline scripts or styles, so no
// injected registration snippet (src/main.tsx registers sw.js itself) and no generated manifest.
export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      injectRegister: false,
      manifest: false,
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,png,webmanifest}'],
      },
    }),
  ],
  build: {
    outDir: 'dist',
    // One small app: a single chunk keeps the offline cache simple; no inline assets (CSP).
    assetsInlineLimit: 0,
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.ts'],
  },
});
