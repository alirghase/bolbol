import { defineConfig } from 'vitest/config';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';

// Bolbol is served from the site root (/bolbol/); the Persian 1000 phrase screen is
// deployed beside it at phrases/. A relative base and hash routes keep it working.
export default defineConfig({
  base: './',
  plugins: [
    preact(),
    VitePWA({
      // autoUpdate: a new deploy activates on its own and the page reloads, so the
      // installed Mac/iPhone app never sits on an old build waiting for a prompt.
      registerType: 'autoUpdate',
      includeAssets: ['icon.png', 'icon-192.png', 'apple-touch-icon.png', 'favicon-32.png', 'icon.svg'],
      manifest: {
        name: 'Bolbol · بلبل',
        short_name: 'Bolbol',
        // Bolbol is the one app for /bolbol/ (the phrase screen at phrases/ is inside it).
        // The id must be an absolute path: a relative id resolves against the ORIGIN, not
        // this folder, so './' meant https://alirghase.github.io/ and collided with Health.
        id: '/bolbol/',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#f6efe4',
        theme_color: '#f6efe4',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icon.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          // Full-bleed with the bird inside the central 70%, so Android's mask doesn't clip it.
          { src: 'icon.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,woff2,json}'],
        // phrases/ is a separate page with its own service worker, and lab/ is the old
        // address that redirects here: never answer those with Bolbol's index.html.
        navigateFallbackDenylist: [/\/phrases\//, /\/lab\//],
      },
    }),
  ],
  test: { environment: 'happy-dom', setupFiles: ['src/test-setup.ts'] },
});
