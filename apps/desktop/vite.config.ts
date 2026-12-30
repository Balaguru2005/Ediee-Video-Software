import tailwind from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Lets local AI use several CPU threads. Production hosts must send the same headers.
const headers = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' };

export default defineConfig({
  plugins: [react(), tailwind()],
  server: { port: 1420, strictPort: true, headers },
  optimizeDeps: { exclude: ['onnxruntime-web'], include: ['mediabunny', 'phonemizer', '@huggingface/transformers'] },
  build: { target: 'es2023', sourcemap: true, chunkSizeWarningLimit: 1500 },
  worker: { format: 'es' },
});
