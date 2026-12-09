import { fileURLToPath, URL } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        // TODO(người dựng): đổi tên thương hiệu thật của quán.
        name: 'Đặt món',
        short_name: 'Đặt món',
        description: 'Đặt món ăn tại quán',
        lang: 'vi',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        // Manifest không đọc được CSS custom property nên buộc phải là mã màu
        // literal; giữ khớp với --color-bg trong tokens.css.
        background_color: '#fff8f0',
        theme_color: '#fff8f0',
        icons: [
          {
            src: '/icons/icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any',
          },
          {
            src: '/icons/icon-maskable.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        // Chỉ precache tài nguyên tĩnh. Không cache dữ liệu đơn hàng / RPC.
        globPatterns: ['**/*.{js,css,html,svg,woff2}'],
        navigateFallback: '/index.html',
        cleanupOutdatedCaches: true,
        // Bản mới phải thay bản cũ ngay. Thiếu hai dòng này, client giữ bundle
        // cũ vô thời hạn (từng gây lỗi gửi sai khoá Supabase sau khi deploy).
        skipWaiting: true,
        clientsClaim: true,
      },
      devOptions: { enabled: false },
    }),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    css: false,
    restoreMocks: true,
    pool: 'threads',
  },
})
