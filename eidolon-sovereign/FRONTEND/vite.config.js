import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  root: '.',
  publicDir: 'public',
  
  build: {
    outDir: 'dist',
    sourcemap: true,
    minify: 'terser',
    target: 'esnext',
    rollupOptions: {
      input: {
        main: './index.html'
      },
      output: {
        manualChunks: {
          'cognitive-engines': [
            './src/genesis-void/cognitive-engines/gpu-acceleration-orchestrator.js',
            './src/genesis-void/cognitive-engines/pattern-crystallization-orchestrator.js'
          ],
          'neuro-tracker': [
            './src/genesis-void/cognitive-engines/neuro-tracker/ghost-tracking-core.js',
            './src/genesis-void/cognitive-engines/neuro-tracker/hesitation-algorithm.js'
          ]
        }
      }
    },
    terserOptions: {
      compress: {
        drop_console: false, // Keep console for debugging in production
        drop_debugger: true
      }
    }
  },
  
  server: {
    port: 3000,
    host: true,
    strictPort: true,
    open: false,
    cors: true,
    headers: {
      'Cross-Origin-Embedder-Policy': 'require-corp',
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()'
    }
  },
  
  preview: {
    port: 4173,
    host: true
  },
  
  optimizeDeps: {
    include: ['three', 'gsap', 'mitt'],
    exclude: []
  },
  
  plugins: [
    VitePWA({
      registerType: 'prompt',
      injectRegister: null,
      disable: true,
      includeAssets: ['assets/**/*'],
      manifest: {
        name: 'EIDOLON SOVEREIGN',
        short_name: 'EIDOLON',
        description: 'Digital organism that renders the internet obsolete',
        theme_color: '#FFFFFF',
        background_color: '#FFFFFF',
        display: 'fullscreen',
        orientation: 'any',
        icons: [
          {
            src: '/assets/eidolon-icon-192.png',
            sizes: '192x192',
            type: 'image/png'
          },
          {
            src: '/assets/eidolon-icon-512.png',
            sizes: '512x512',
            type: 'image/png'
          }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/api\.eidolon\.sovereign\/.*/i,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'eidolon-api-cache',
              expiration: {
                maxEntries: 100,
                maxAgeSeconds: 60 * 60 // 1 hour
              }
            }
          }
        ]
      }
    })
  ],
  
  resolve: {
    alias: {
      '@': '/src',
      '@genesis': '/src/genesis-void',
      '@engines': '/src/genesis-void/cognitive-engines',
      '@utils': '/src/utils'
    }
  },
  
  css: {
    devSourcemap: true
  },
  
  define: {
    'import.meta.env.EIDOLON_VERSION': JSON.stringify('2.1.0'),
    'import.meta.env.EIDOLON_BUILD_TIME': JSON.stringify(new Date().toISOString())
  }
});
