import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      // Precache the app shell (HTML/CSS/JS) so the site opens from the
      // device's own cache with zero network requests after the first visit.
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico}'],
        // Firestore's own IndexedDB persistence handles patient data caching
        // separately (see src/firebase.js) — this only caches the app itself.
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.origin.includes('firestore.googleapis.com'),
            handler: 'NetworkFirst',
            options: { cacheName: 'firestore-fallback', networkTimeoutSeconds: 3 },
          },
        ],
      },
      manifest: {
        name: 'RuralCare',
        short_name: 'RuralCare',
        description: 'Barcha aholi birdek muhim — internetsiz hududlar uchun offline-first patronaj monitoring platformasi.',
        theme_color: '#123F38',
        background_color: '#123F38',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: '/pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
});
