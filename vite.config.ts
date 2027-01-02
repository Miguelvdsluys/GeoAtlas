/// <reference types="vitest" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import path from 'node:path';

export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    // In the native app (Capacitor) assets are bundled, so no service worker is needed (disabled, but the
    // registration module still resolves so src/lib/pwa.ts builds in both modes).
    VitePWA({
      disable: mode === 'app',
      // Registered from src/lib/pwa.ts, which checks for updates and decides when to reload into a new version.
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon.png', 'icons/*.png'],
      manifest: {
        name: 'GeoAtlas – ontdek en leer de wereld',
        short_name: 'GeoAtlas',
        description: 'Interactieve wereldatlas, quizzen en slimme leermodus voor geografie.',
        lang: 'nl',
        theme_color: '#0b1b2b',
        background_color: '#07131f',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // The privacy policy always comes from the website itself, never from an older stored copy.
        globIgnores: ['**/node_modules/**/*', 'privacy.html', 'sw-replace-old.js'],
        importScripts: ['/sw-replace-old.js'],
        navigateFallbackDenylist: [/^\/privacy(\.html)?$/],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        runtimeCaching: [
          { urlPattern: /\/photos\/.*\.jpg$/, handler: 'CacheFirst', options: { cacheName: 'photos', expiration: { maxEntries: 900, maxAgeSeconds: 60 * 60 * 24 * 60 } } },
          { urlPattern: /\/old-flags\/.*\.webp$/, handler: 'CacheFirst', options: { cacheName: 'old-flags', expiration: { maxEntries: 150 } } },
          { urlPattern: /\/data\/.*\.json$/, handler: 'StaleWhileRevalidate', options: { cacheName: 'geo-data' } },
          { urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\//, handler: 'CacheFirst', options: { cacheName: 'fonts', expiration: { maxEntries: 20 } } },
          { urlPattern: /^https:\/\/(en|nl)\.wikipedia\.org\/api\//, handler: 'StaleWhileRevalidate', options: { cacheName: 'wiki-api', expiration: { maxEntries: 300 } } },
          { urlPattern: /^https:\/\/upload\.wikimedia\.org\//, handler: 'CacheFirst', options: { cacheName: 'wiki-img', expiration: { maxEntries: 300, maxAgeSeconds: 60 * 60 * 24 * 60 } } },
        ],
      },
    }),
  ],
  resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
  build: {
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom', 'react-router-dom'],
          d3: ['d3-geo', 'd3-geo-projection', 'd3-zoom', 'd3-selection', 'd3-scale', 'd3-scale-chromatic', 'topojson-client'],
          charts: ['recharts'],
          motion: ['framer-motion'],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
  },
}));
