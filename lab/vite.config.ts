import { defineConfig } from 'vitest/config';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';

// Bolbol is served from <repo>/lab/ on GitHub Pages, next to Persian 1000 at the root.
// A relative base and hash routes keep it working whatever the repository is called.
export default defineConfig({
  base: './',
  plugins: [
    preact(),
    VitePWA({
      // autoUpdate: a new deploy activates on its own and the page reloads, so the
      // installed Mac/iPhone app never sits on an old build waiting for a prompt.
      registerType: 'autoUpdate',
      includeAssets: ['icon.png'],
      manifest: {
        name: 'Bolbol · بلبل',
        short_name: 'Bolbol',
        // Its own identity and scope (/bolbol/lab/), so it installs as its own app and is
        // never claimed by Persian 1000 (/bolbol/) or any other app on alirghase.github.io.
        // The id must be an absolute path: a relative id resolves against the ORIGIN, not
        // this folder, so './' meant https://alirghase.github.io/ and collided with Health.
        id: '/bolbol/lab/',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#f6efe4',
        theme_color: '#f6efe4',
        icons: [{ src: 'icon.png', sizes: '512x512', type: 'image/png', purpose: 'any' }],
      },
      workbox: { globPatterns: ['**/*.{js,css,html,png,woff2,json}'] },
    }),
  ],
  test: { environment: 'happy-dom', setupFiles: ['src/test-setup.ts'] },
});
