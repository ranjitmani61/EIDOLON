import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { visualizer } from 'rollup-plugin-visualizer';
import { VitePWA } from 'vite-plugin-pwa';
import { viteStaticCopy } from 'vite-plugin-static-copy';
import wasm from 'vite-plugin-wasm';
import topLevelAwait from 'vite-plugin-top-level-await';
import glsl from 'vite-plugin-glsl';
import viteTsconfigPaths from 'vite-tsconfig-paths';
import checker from 'vite-plugin-checker';
import path from 'path';
import fs from 'fs';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const isProduction = mode === 'production';
  
  return {
    root: '.',
    base: '/',
    publicDir: 'public',
    
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
        '@cognitive': path.resolve(__dirname, './src/genesis-void/cognitive-engines'),
        '@ui': path.resolve(__dirname, './src/genesis-void/ui-components'),
        '@sensors': path.resolve(__dirname, './src/utils/biometrics/sensor-adapters'),
        '@shaders': path.resolve(__dirname, './src/genesis-void/ui-components/void-canvas/shaders'),
        '@assets': path.resolve(__dirname, './public/assets'),
      },
      extensions: ['.js', '.jsx', '.ts', '.tsx', '.json', '.wasm'],
    },
    
    server: {
      port: 3000,
      host: '0.0.0.0',
      open: false,
      strictPort: false,
      cors: true,
      headers: {
        'Cross-Origin-Opener-Policy': 'same-origin',
        'Cross-Origin-Embedder-Policy': 'require-corp',
      },
      fs: {
        strict: true,
        allow: ['..'],
      },
      proxy: {
        '/api': {
          target: 'http://localhost:8080',
          changeOrigin: true,
          secure: false,
        },
        '/ws': {
          target: 'ws://localhost:8080',
          ws: true,
        },
      },
      hmr: {
        overlay: true,
      },
    },
    
    preview: {
      port: 4173,
      host: true,
      open: true,
    },
    
    build: {
      outDir: 'dist',
      sourcemap: isProduction ? 'hidden' : true,
      target: ['chrome87', 'firefox78', 'safari14', 'edge88'],
      minify: isProduction ? 'esbuild' : false,
      cssMinify: isProduction,
      cssCodeSplit: true,
      reportCompressedSize: false,
      rollupOptions: {
        input: {
          main: path.resolve(__dirname, 'index.html'),
        },
        output: {
          manualChunks(id) {
            if (id.includes('node_modules')) {
              if (id.includes('react')) {
                return 'vendor-react';
              }
              if (id.includes('three') || id.includes('webgpu')) {
                return 'vendor-graphics';
              }
              if (id.includes('d3') || id.includes('chart')) {
                return 'vendor-visualization';
              }
              return 'vendor';
            }
            if (id.includes('src/genesis-void/cognitive-engines')) {
              return 'cognitive';
            }
            if (id.includes('src/utils/biometrics')) {
              return 'biometrics';
            }
          },
          chunkFileNames: isProduction 
            ? 'js/[name]-[hash].js'
            : 'js/[name].js',
          entryFileNames: isProduction 
            ? 'js/[name]-[hash].js'
            : 'js/[name].js',
          assetFileNames: ({ name }) => {
            if (/\.(gif|jpe?g|png|svg|webp|avif)$/.test(name ?? '')) {
              return 'assets/images/[name]-[hash][extname]';
            }
            if (/\.(woff2?|eot|ttf|otf)$/.test(name ?? '')) {
              return 'assets/fonts/[name]-[hash][extname]';
            }
            if (/\.(mp3|wav|ogg|flac)$/.test(name ?? '')) {
              return 'assets/audio/[name]-[hash][extname]';
            }
            if (/\.(glsl|vert|frag|wgsl)$/.test(name ?? '')) {
              return 'shaders/[name]-[hash][extname]';
            }
            return 'assets/[name]-[hash][extname]';
          },
          format: 'es',
          exports: 'named',
          interop: 'auto',
          esModule: true,
          preserveModules: false,
          preserveModulesRoot: 'src',
          generatedCode: {
            constBindings: true,
          },
          validate: true,
          compact: isProduction,
        },
        treeshake: {
          preset: 'recommended',
          moduleSideEffects: false,
          propertyReadSideEffects: false,
          tryCatchDeoptimization: false,
        },
        external: ['fs', 'path', 'crypto'],
      },
      commonjsOptions: {
        requireReturnsDefault: 'auto',
      },
      chunkSizeWarningLimit: 1000,
      emptyOutDir: true,
      copyPublicDir: true,
    },
    
    esbuild: {
      drop: isProduction ? ['console', 'debugger'] : [],
      legalComments: 'none',
      minifyIdentifiers: isProduction,
      minifySyntax: isProduction,
      minifyWhitespace: isProduction,
      treeShaking: true,
      target: 'es2022',
      jsx: 'automatic',
      jsxDev: !isProduction,
      jsxImportSource: 'react',
      supported: {
        'top-level-await': true,
      },
    },
    
    plugins: [
      react({
        jsxImportSource: 'react',
        babel: {
          plugins: [
            ['@babel/plugin-transform-runtime', {
              regenerator: true,
            }],
          ],
        },
        include: '**/*.{jsx,tsx}',
        fastRefresh: !isProduction,
        exclude: /node_modules/,
      }),
      
      viteTsconfigPaths(),
      
      glsl({
        include: [
          '**/*.glsl',
          '**/*.vert',
          '**/*.frag',
          '**/*.wgsl',
        ],
        exclude: /node_modules/,
        compress: isProduction,
      }),
      
      wasm(),
      
      topLevelAwait(),
      
      viteStaticCopy({
        targets: [
          {
            src: 'public/*',
            dest: '.',
          },
          {
            src: 'src/genesis-void/ui-components/void-canvas/shaders/*',
            dest: 'shaders',
          },
          {
            src: 'public/assets/*',
            dest: 'assets',
          },
        ],
      }),
      
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['favicon.svg', 'robots.txt', 'sitemap.xml'],
        manifest: false, // We'll use our existing manifest.json
        workbox: {
          globPatterns: ['**/*.{js,css,html,svg,png,jpg,jpeg,gif,webp,avif,woff2,woff,eot,ttf,otf}'],
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/api\.eidolon\.sovereign\/.*/i,
              handler: 'NetworkFirst',
              options: {
                cacheName: 'api-cache',
                expiration: {
                  maxEntries: 50,
                  maxAgeSeconds: 24 * 60 * 60, // 24 hours
                },
                networkTimeoutSeconds: 10,
              },
            },
            {
              urlPattern: /\.(?:png|jpg|jpeg|svg|gif|webp|avif)$/,
              handler: 'CacheFirst',
              options: {
                cacheName: 'images-cache',
                expiration: {
                  maxEntries: 100,
                  maxAgeSeconds: 30 * 24 * 60 * 60, // 30 days
                },
              },
            },
            {
              urlPattern: /\.(?:js|css)$/,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'static-resources',
              },
            },
          ],
          skipWaiting: true,
          clientsClaim: true,
          sourcemap: false,
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/api/, /^\/ws/],
        },
        devOptions: {
          enabled: !isProduction,
          type: 'module',
          navigateFallback: 'index.html',
        },
      }),
      
      checker({
        typescript: true,
        eslint: {
          lintCommand: 'eslint "src/**/*.{js,jsx,ts,tsx}"',
        },
        overlay: {
          initialIsOpen: false,
        },
      }),
      
      ...(isProduction ? [
        visualizer({
          filename: 'dist/stats.html',
          open: false,
          gzipSize: true,
          brotliSize: true,
        }),
      ] : []),
    ],
    
    css: {
      devSourcemap: !isProduction,
      modules: {
        generateScopedName: isProduction
          ? '[hash:base64:8]'
          : '[name]__[local]--[hash:base64:5]',
        hashPrefix: 'eidolon',
        localsConvention: 'camelCaseOnly',
      },
      preprocessorOptions: {
        scss: {
          additionalData: `
            @import "@/styles/variables.scss";
            @import "@/styles/mixins.scss";
          `,
        },
      },
      postcss: {
        plugins: [
          require('autoprefixer')({
            overrideBrowserslist: [
              'last 2 Chrome versions',
              'last 2 Firefox versions',
              'last 2 Safari versions',
              'last 2 Edge versions',
            ],
          }),
          require('cssnano')(isProduction ? {
            preset: 'default',
          } : false),
        ],
      },
    },
    
    json: {
      namedExports: true,
      stringify: false,
    },
    
    optimizeDeps: {
      include: [
        'react',
        'react-dom',
        'react/jsx-runtime',
        'three',
        '@react-three/fiber',
        '@react-three/drei',
        'zustand',
      ],
      exclude: [
        '@tensorflow/tfjs-backend-webgpu',
        '@webgpu/types',
      ],
      esbuildOptions: {
        target: 'es2022',
        supported: {
          'top-level-await': true,
        },
      },
      force: !isProduction,
    },
    
    define: {
      __APP_VERSION__: JSON.stringify(process.env.npm_package_version),
      __BUILD_TIME__: JSON.stringify(new Date().toISOString()),
      __DEV__: !isProduction,
      __PROD__: isProduction,
      'process.env.NODE_ENV': JSON.stringify(mode),
      'global': 'globalThis',
    },
    
    logLevel: 'info',
    clearScreen: false,
  };
});