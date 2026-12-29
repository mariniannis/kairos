import { defineConfig, loadEnv, type Plugin } from 'vite';
import { readFileSync, writeFileSync } from 'node:fs';

/** _headers generat la build: CSP-ul conține exact proiectul Supabase din configurare (sau nimic, în modul offline). */
function headers(mode: string): Plugin {
  return {
    name: 'kairos-headers', apply: 'build',
    closeBundle() {
      const env = loadEnv(mode, process.cwd(), 'VITE_');
      const src = readFileSync('public/_headers', 'utf8');
      const origin = env.VITE_SUPABASE_URL ? new URL(env.VITE_SUPABASE_URL).origin : '';
      const out = src.replace(' https://<proiect>.supabase.co', origin ? ` ${origin}` : '');
      writeFileSync('dist/_headers', out);
    },
  };
}
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({ mode }) => ({
  envDir: process.env.VITEST ? 'src' : '.', // testele rulează mereu fără .env.local, deci niciodată pe serverul real
  plugins: [
    react(),
    headers(mode),
    VitePWA({
      registerType: 'prompt', // actualizarea se instalează doar după confirmarea ta (ARCHITECTURE §10)
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Kairos',
        short_name: 'Kairos',
        description: 'Timpul, temele, mâncarea și banii tăi, într-un singur loc.',
        lang: 'ro',
        theme_color: '#0C0D11',
        background_color: '#0C0D11',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,wasm}'],
        globIgnores: ['**/zx-*.js'], // dicționarele de parole (~1,8 MB) nu intră la instalare; se descarcă doar la creare cont
        runtimeCaching: [{ urlPattern: /\/assets\/zx-.*\.js$/, handler: 'CacheFirst', options: { cacheName: 'zx', expiration: { maxEntries: 8 } } }],
        importScripts: ['push-sw.js'],
        navigateFallbackDenylist: [/^\/(termeni|confidentialitate|cookies)/], // Cloudflare scoate „.html”; la reîncărcare rămâi pe pagina legală
      },
    }),
  ],
  build: {
    target: 'es2022',
    rollupOptions: { output: { chunkFileNames: (ch) => (ch.moduleIds.some((id) => id.includes('@zxcvbn-ts')) ? 'assets/zx-[hash].js' : 'assets/[name]-[hash].js') } },
  },
}));
