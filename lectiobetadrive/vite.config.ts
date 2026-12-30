import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

import { compressed } from './build/compressed.ts';
import { offline } from './build/offline.ts';
import { pdfjsFiles } from './build/pdfjsFiles.ts';

// Phones that no longer receive browser updates are part of the audience.
const target = ['chrome91', 'safari15', 'firefox91'];

export default defineConfig({
  // Relative addresses: the built folder works at any address.
  base: './',
  plugins: [react(), compressed(), pdfjsFiles(), offline()],
  // PDF.js starts its worker as a module.
  worker: { format: 'es' },
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: {
    target,
    cssTarget: target,
    chunkSizeWarningLimit: 1200,
    // The licences of everything that is put online with the application.
    license: { fileName: 'licenses.txt' },
    rolldownOptions: {
      output: {
        // Some servers do not know the .mjs extension.
        assetFileNames: (file) =>
          file.names[0]?.endsWith('.mjs') ? 'assets/[name]-[hash].js' : 'assets/[name]-[hash][extname]',
      },
    },
  },
});
