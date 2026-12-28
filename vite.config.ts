import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(({ command }) => {
  const viteBuildId =
    process.env.APP_BUILD_ID?.trim() ||
    `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const effectiveBuildId = command === 'build' ? viteBuildId : 'dev';

  return {
    define: {
      __KANZ_BUILD_ID__: JSON.stringify(effectiveBuildId),
    },
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['icon.svg', 'apple-touch-icon.png', 'pwa-192x192.png', 'pwa-512x512.png'],
        manifest: {
          id: '/',
          name: 'كنز اليمن | التجارة والخدمات المتكاملة',
          short_name: 'كنز اليمن',
          description: 'كنز اليمن - بوابتك الشاملة للتجارة، العقارات، الحراج، النقل، والخدمات الحرفية في جميع محافظات اليمن.',
          theme_color: '#0F1419',
          background_color: '#F7F6F2',
          display: 'standalone',
          orientation: 'portrait',
          categories: ['shopping', 'business', 'lifestyle'],
          start_url: '/',
          scope: '/',
          lang: 'ar',
          dir: 'rtl',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
          shortcuts: [
            {
              name: 'المستشفيات والعيادات',
              short_name: 'الصحة',
              url: '/?section=healthcare',
              icons: [{ src: '/pwa-192x192.png', sizes: '192x192' }],
            },
            {
              name: 'الوظائف والفرص المهنية',
              short_name: 'الوظائف',
              url: '/?section=jobs',
              icons: [{ src: '/pwa-192x192.png', sizes: '192x192' }],
            },
          ],
        },
        workbox: {
          importScripts: ['/push-sw.js'],
          globPatterns: ['**/*.{js,css,html,ico,svg,woff,woff2}'],
          globIgnores: ['**/assets/aistudio/**', '**/src/assets/**', '**/build-meta.json'],
          navigateFallbackDenylist: [/^\/api\//, /^\/__cookie_check/, /^\/_aistudio-/, /^\/ws/, /^\/build-meta\.json/],
          maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
          skipWaiting: true,
          clientsClaim: true,
          cleanupOutdatedCaches: true,
          runtimeCaching: [
            {
              urlPattern: /^\/(?:api\/sync\/version|api\/events\/stream|build-meta\.json)/i,
              handler: 'NetworkOnly',
            },
            {
              urlPattern: /^\/(?:src\/assets\/images|api\/media)\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'kanz-media-cache-v2',
                expiration: {
                  maxEntries: 120,
                  maxAgeSeconds: 30 * 24 * 60 * 60,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^\/api\/(healthcare\/facilities|jobs)$/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'kanz-community-hub-v1',
                expiration: {
                  maxEntries: 20,
                  maxAgeSeconds: 15 * 60,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^\/api\/locations\/yemen$/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'kanz-static-geo-v1',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 7 * 24 * 60 * 60,
                },
              },
            },
            {
              urlPattern: /^\/api\/(growth\/coupons\/active|growth\/recommendations|public\/config)/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'kanz-public-growth-v1',
                expiration: {
                  maxEntries: 30,
                  maxAgeSeconds: 60 * 60,
                },
              },
            },
            {
              urlPattern: /^\/api\/(wallet|orders|auth|admin|offline)/i,
              handler: 'NetworkOnly',
            },
          ],
        },
        devOptions: {
          enabled: false,
        },
      }),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds, and writes build-meta.json for instant client deploy checks.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {
              recursive: true,
              force: true,
              filter: (src) => !path.basename(src).startsWith('char_'),
            });
          }
          if (fs.existsSync(distDir)) {
            fs.writeFileSync(
              path.resolve(distDir, 'build-meta.json'),
              JSON.stringify(
                {
                  buildId: viteBuildId,
                  builtAt: new Date().toISOString(),
                },
                null,
                2
              ),
              'utf8'
            );
          }
        },
      },
    ],
    build: {
      chunkSizeWarningLimit: 700,
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'vendor-react',
                test: /[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/,
                priority: 30,
              },
              {
                name: 'vendor-icons',
                test: /[\\/]node_modules[\\/]lucide-react[\\/]/,
                priority: 25,
              },
              {
                name: 'vendor-firebase',
                test: /[\\/]node_modules[\\/]firebase[\\/]/,
                priority: 25,
              },
              {
                name: 'vendor-maps',
                test: /[\\/]node_modules[\\/]@vis\.gl[\\/]/,
                priority: 22,
              },
              {
                name: 'vendor-zxing',
                test: /[\\/]node_modules[\\/]@zxing[\\/]/,
                priority: 21,
              },
              {
                name: 'vendor-motion',
                test: /[\\/]node_modules[\\/]motion[\\/]/,
                priority: 20,
              },
              {
                name: 'vendor-three',
                test: /[\\/]node_modules[\\/]three[\\/]/,
                priority: 24,
              },
            ],
          },
        },
      },
    },
    optimizeDeps: {
      include: [
        'react',
        'react-dom',
        'react-dom/client',
        'react/jsx-runtime',
        'react/jsx-dev-runtime',
        'lucide-react',
        'motion',
        'three',
        'three/addons/environments/RoomEnvironment.js',
      ],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      hmr:
        process.env.DISABLE_HMR === 'true' || Boolean(process.env.K_SERVICE)
          ? false
          : true,
      watch:
        process.env.DISABLE_HMR === 'true' || Boolean(process.env.K_SERVICE)
          ? null
          : {
              usePolling: true,
              interval: 300,
              ignored: ['**/data/**', '**/.playwright-cli/**', '**/dist/**', '**/backups/**'],
            },
    },
  };
});
