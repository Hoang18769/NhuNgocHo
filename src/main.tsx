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

// PWA: SW mới tự kích hoạt, nhưng không tự tải lại trang vì giỏ hàng lưu trên máy
// (ui-design §10.4). Hiện banner để người dùng tự chọn tải lại.
function showUpdateBanner() {
  if (document.getElementById('pwa-update-banner')) return

  const banner = document.createElement('div')
  banner.id = 'pwa-update-banner'
  banner.setAttribute('role', 'status')
  banner.setAttribute('aria-live', 'polite')
  banner.style.cssText = [
    'position: fixed',
    'top: calc(var(--safe-top) + var(--space-3))',
    'left: 50%',
    'transform: translateX(-50%)',
    'z-index: var(--z-toast)',
    'display: flex',
    'align-items: center',
    'gap: var(--space-2)',
    'width: min(calc(100vw - 24px), 420px)',
    'padding: var(--space-3) var(--space-4)',
    'border: 1px solid var(--color-border-strong)',
    'border-radius: var(--radius-lg)',
    'background: var(--color-surface)',
    'color: var(--color-text)',
    'box-shadow: var(--shadow-lg)',
    'font-size: var(--text-sm)',
  ].join(';')

  const message = document.createElement('span')
  message.textContent = 'Có bản mới'
  message.style.cssText = 'flex: 1; font-weight: var(--weight-semibold)'

  const laterButton = document.createElement('button')
  laterButton.type = 'button'
  laterButton.textContent = 'Để sau'
  laterButton.style.cssText = [
    'min-height: 44px',
    'padding: 0 var(--space-2)',
    'border: 0',
    'background: transparent',
    'color: var(--color-text-muted)',
    'font: inherit',
    'cursor: pointer',
    'white-space: nowrap',
  ].join(';')
  laterButton.addEventListener('click', () => banner.remove())

  const reloadButton = document.createElement('button')
  reloadButton.type = 'button'
  reloadButton.textContent = 'Tải lại'
  reloadButton.style.cssText = [
    'min-height: 44px',
    'padding: 0 var(--space-4)',
    'border: 0',
    'border-radius: var(--radius-md)',
    'background: var(--color-primary)',
    'color: var(--color-primary-contrast)',
    'font: inherit',
    'font-weight: var(--weight-semibold)',
    'cursor: pointer',
    'white-space: nowrap',
  ].join(';')
  reloadButton.addEventListener('click', () => {
    reloadButton.disabled = true
    reloadButton.textContent = 'Đang tải lại…'
    window.location.reload()
  })

  banner.append(message, laterButton, reloadButton)
  document.body.appendChild(banner)
}

// Không cache dữ liệu đơn hàng.
registerSW({ immediate: true, onNeedReload: showUpdateBanner })

// Một kênh realtime cho toàn app: bảng nào đổi thì cache của bảng đó cũ đi.
startCacheInvalidation()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <CartProvider>
      <RouterProvider router={router} />
      <Toaster
        position="bottom-center"
        richColors
        className="app-toaster"
        toastOptions={{ className: 'app-toast' }}
        offset={{
          bottom: 'calc(var(--layout-bottom-nav-height) + var(--safe-bottom) + 96px)',
        }}
        mobileOffset={{
          bottom: 'calc(var(--layout-bottom-nav-height) + var(--safe-bottom) + 96px)',
        }}
      />
    </CartProvider>
  </StrictMode>,
)
