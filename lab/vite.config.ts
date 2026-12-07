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
      registerType: 'prompt',
      includeAssets: ['icon.png'],
      manifest: {
        name: 'Bolbol · بلبل',
        short_name: 'Bolbol',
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
