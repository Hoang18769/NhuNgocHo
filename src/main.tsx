import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router-dom'
import { registerSW } from 'virtual:pwa-register'
import { router } from './app/router'
import { CartProvider } from '@/features/cart'
import { Toaster } from 'sonner'
import './index.css'

// PWA: tự cập nhật khi có bản mới. Không cache dữ liệu đơn hàng.
registerSW({ immediate: true })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <CartProvider>
      <RouterProvider router={router} />
      <Toaster
        position="top-center"
        richColors
        className="app-toaster"
        toastOptions={{ className: 'app-toast' }}
        offset={{ top: 'calc(var(--layout-header-height) + var(--safe-top) + var(--space-3))' }}
        mobileOffset={{
          top: 'calc(var(--layout-header-height) + var(--safe-top) + var(--space-3))',
        }}
      />
    </CartProvider>
  </StrictMode>,
)
