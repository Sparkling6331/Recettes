import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import pkg from './package.json' with { type: 'json' }

const base = '/Recettes/'

export default defineConfig({
  base,
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [
    {
      // Lu par src/update.ts pour savoir qu'une version plus récente est en ligne.
      name: 'app-resources',
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'ocr/LICENSE.txt', source: readFileSync('node_modules/tesseract.js-core/LICENSE') })
        this.emitFile({ type: 'asset', fileName: 'ocr/fra.traineddata.gz', source: readFileSync('node_modules/@tesseract.js-data/fra/4.0.0_best_int/fra.traineddata.gz') })
        this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version: pkg.version }) })
      },
    },
    react(),
    VitePWA({
      registerType: 'prompt',
      manifest: {
        name: 'Recettes',
        short_name: 'Recettes',
        description: 'Le livre de recettes de la famille',
        lang: 'fr',
        theme_color: '#fffdf6',
        background_color: '#fffdf6',
        display: 'standalone',
        orientation: 'portrait',
        start_url: base,
        scope: base,
        icons: [
          { src: `${base}icons/icon-192.png`, sizes: '192x192', type: 'image/png' },
          { src: `${base}icons/icon-512.png`, sizes: '512x512', type: 'image/png' },
          { src: `${base}icons/icon-maskable-512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        globPatterns: ['**/*.{js,css,html,png,svg,woff2,gz}'],
        globIgnores: ['version.json'],
      },
    }),
  ],
})
