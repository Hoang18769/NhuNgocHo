import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router-dom'
import { registerSW } from 'virtual:pwa-register'
import { router } from './app/router'
import { CartProvider } from '@/features/cart'
import { Toaster } from 'sonner'
import { startCacheInvalidation } from '@/data/cache'
import './index.css'
import 'leaflet/dist/leaflet.css'

// PWA/web: khi có bản mới phải tự tải lại để luôn ở bản mới nhất (không để
// người dùng kẹt ở bundle cũ do cache). Giỏ hàng lưu localStorage nên reload
// không làm mất giỏ.
let updateReloadStarted = false
function reloadForUpdate() {
  if (updateReloadStarted) return
  updateReloadStarted = true
  window.location.reload()
}

registerSW({
  immediate: true,
  onNeedReload: reloadForUpdate,
  onRegisteredSW(_swUrl, registration) {
    if (!registration) return
    const checkForUpdate = () => {
      if (document.visibilityState !== 'visible') return
      // registration.update() tải sw.js từ mạng; SW mới tự skipWaiting rồi
      // controllerchange/activated sẽ reload trang.
      void registration.update().catch(() => {})
    }
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') checkForUpdate()
    })
    window.addEventListener('focus', checkForUpdate)
    window.addEventListener('online', checkForUpdate)
    // PWA mở lâu không đóng: vẫn kiểm tra bản mới định kỳ.
    window.setInterval(checkForUpdate, 60_000)
  },
})

// Các tab đã mở (kể cả tab không phải tab vừa phát hiện update) cũng tự tải lại
// khi SW mới chiếm quyền điều khiển.
if ('serviceWorker' in navigator) {
  const hadController = Boolean(navigator.serviceWorker.controller)
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController) reloadForUpdate()
  })
}

// Một kênh realtime cho toàn app: bảng nào đổi thì cache của bảng đó cũ đi.
startCacheInvalidation()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <CartProvider>
      <RouterProvider router={router} />
      <Toaster
        position="top-center"
        richColors
        className="app-toaster"
        toastOptions={{ className: 'app-toast' }}
        offset={{
          top: 'calc(var(--safe-top) + var(--space-3))',
        }}
        mobileOffset={{
          top: 'calc(var(--safe-top) + var(--space-3))',
        }}
      />
    </CartProvider>
  </StrictMode>,
)
