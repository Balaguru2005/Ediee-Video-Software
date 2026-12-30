import tailwind from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// Lets local AI use several CPU threads. Production hosts must send the same headers.
const headers = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' };

export default defineConfig({
  plugins: [
    react(), tailwind(),
    VitePWA({
      registerType: 'prompt', // Never reload under someone who is editing.
      injectRegister: 'script-defer',
      manifest: { name: 'Open Video Editor', short_name: 'Video Editor', id: '/', display: 'standalone', background_color: '#121213', theme_color: '#121213', icons: [{ src: 'icon.svg', sizes: 'any', type: 'image/svg+xml' }, { src: 'icon-192.png', sizes: '192x192', type: 'image/png' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png' }, { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }] },
      // The AI runtime is part of the app, so it is cached too and works offline.
      workbox: { globPatterns: ['**/*.{js,mjs,css,html,svg,png,wasm,woff2,webp}'], maximumFileSizeToCacheInBytes: 40 * 2 ** 20, navigateFallback: 'index.html' },
    }),
  ],
  server: { port: 5173, strictPort: true, headers },
  preview: { port: 4173, strictPort: true, headers },
  optimizeDeps: { exclude: ['onnxruntime-web'], include: ['mediabunny', 'phonemizer', '@huggingface/transformers'] },
  build: { target: 'es2023', sourcemap: true, chunkSizeWarningLimit: 1500 },
  worker: { format: 'es' },
});
