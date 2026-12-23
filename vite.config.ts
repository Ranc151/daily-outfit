import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { VitePWA } from 'vite-plugin-pwa'
import { weatherProxyPlugin } from './server/api.mjs'

export default defineConfig({
  plugins: [
    vue(),
    weatherProxyPlugin(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'],
      manifest: {
        name: '今天穿什么',
        short_name: '今天穿什么',
        description: '个人衣柜的天气与通勤穿搭推荐，数据只存在本机',
        lang: 'zh-CN',
        theme_color: '#20241f',
        background_color: '#f5f1e8',
        display: 'standalone',
        start_url: '/today',
        scope: '/',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: '/icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,woff2}'],
        navigateFallback: '/index.html',
        runtimeCaching: [
          {
            urlPattern: /\/api\/weather/,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'weather-api',
              networkTimeoutSeconds: 5,
              expiration: { maxEntries: 40, maxAgeSeconds: 60 * 60 * 6 },
            },
          },
        ],
      },
    }),
  ],
  server: {
    port: 5173,
    host: true,
    watch: {
      ignored: ['**/android/**'],
    },
  },
  preview: {
    port: 4173,
    host: true,
  },
})
