/// <reference lib="webworker" />
import { precacheAndRoute, cleanupOutdatedCaches, createHandlerBoundToURL } from 'workbox-precaching'
import { NavigationRoute, registerRoute } from 'workbox-routing'
import { clientsClaim } from 'workbox-core'

declare const self: ServiceWorkerGlobalScope

// Precache assets injected by vite-plugin-pwa (injectManifest mode).
precacheAndRoute(self.__WB_MANIFEST)
cleanupOutdatedCaches()

// SPA: mọi đường dẫn điều hướng đều trả về index.html đã precache (bản mới nhất
// sau khi SW cập nhật), không phụ thuộc cache HTTP của trang.
registerRoute(new NavigationRoute(createHandlerBoundToURL('index.html')))

// SW mới kích hoạt ngay, không chờ các tab cũ đóng.
self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting())
})
clientsClaim()

// ---- FR-20: Web Push handler ----

interface PushPayload {
  title?: string
  body?: string
  url?: string
  tag?: string
  icon?: string
  notification_id?: number
  type?: string
}

type PushDeliveryStatus = 'focused' | 'unfocused' | 'none'

function targetIsAdmin(url: string): boolean {
  try {
    const parsed = new URL(url, self.location.origin)
    return parsed.pathname === '/admin' || parsed.pathname.startsWith('/admin/')
  } catch {
    return url.startsWith('/admin')
  }
}

function clientIsAdmin(client: WindowClient): boolean {
  try {
    const path = new URL(client.url).pathname
    return path === '/admin' || path.startsWith('/admin/')
  } catch {
    return false
  }
}

/**
 * Gửi push cho tab đang mở và chờ tab xác nhận đã hiện in-app.
 * - Chỉ bỏ OS notification khi có tab đang focus xác nhận đã xử lý.
 * - Tab cũ (bundle cũ không có listener) hoặc cửa sổ đang bị che sẽ không
 *   xác nhận → vẫn hiện OS notification để không mất thông báo.
 */
function deliverPushToClients(
  clients: readonly WindowClient[],
  payload: PushPayload,
): Promise<PushDeliveryStatus> {
  if (clients.length === 0) return Promise.resolve('none')
  const deliveryId = `${Date.now()}-${Math.random().toString(36).slice(2)}`

  return new Promise((resolve) => {
    let settled = false
    const ports: MessagePort[] = []
    let timer: ReturnType<typeof setTimeout> | undefined

    const finish = (status: PushDeliveryStatus) => {
      if (settled) return
      settled = true
      if (timer !== undefined) clearTimeout(timer)
      for (const port of ports) {
        try {
          port.close()
        } catch {
          // Bỏ qua.
        }
      }
      resolve(status)
    }

    timer = setTimeout(() => finish('none'), 900)

    for (const client of clients) {
      try {
        const channel = new MessageChannel()
        ports.push(channel.port1)
        channel.port1.onmessage = (event: MessageEvent) => {
          const ack = event.data as
            | { type?: string; deliveryId?: string; focused?: boolean }
            | null
          if (ack?.type !== 'nhungocho-push-ack' || ack.deliveryId !== deliveryId) return
          finish(ack.focused === true ? 'focused' : 'unfocused')
        }
        client.postMessage({ type: 'nhungocho-push', payload, deliveryId }, [channel.port2])
      } catch {
        // Tab đã đóng hoặc không nhận message; vẫn thử tab khác.
      }
    }
  })
}

self.addEventListener('push', (event: PushEvent) => {
  let payload: PushPayload = {}
  try {
    payload = event.data ? (event.data.json() as PushPayload) : {}
  } catch {
    payload = { body: event.data?.text() ?? '' }
  }

  const targetUrl = payload.url || '/'
  const wantAdmin = targetIsAdmin(targetUrl)
  const title = payload.title || 'Như Ngọc Hồ'
  // Android xử lý notification cùng tag như "cập nhật" thông báo đang có trong
  // khay: có thể chỉ rung/âm mà không bật biểu ngữ (heads-up). Push mới dùng
  // tag duy nhất (trừ notification_id cố định của bảng notifications) để Android
  // luôn coi là thông báo mới; Topic ở send-push vẫn gộp push chưa giao.
  const baseTag = payload.tag || 'nhungocho-notification'
  const uniqueSuffix =
    payload.notification_id !== undefined
      ? String(payload.notification_id)
      : `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
  const options: NotificationOptions & {
    renotify?: boolean
    timestamp?: number
    vibrate?: number[]
  } = {
    body: payload.body || 'Bạn có thông báo mới.',
    icon: payload.icon || '/icons/icon-192.png',
    badge: '/icons/badge-96.png',
    tag: `${baseTag}-${uniqueSuffix}`,
    renotify: true,
    silent: false,
    vibrate: [200, 100, 200],
    timestamp: Date.now(),
    data: { url: targetUrl, notification_id: payload.notification_id, type: payload.type },
    requireInteraction: false,
  }

  event.waitUntil(
    (async () => {
      // Nếu app đang mở, tab visible đúng vai trò và đang được focus thì để
      // client tự hiện thông báo in-app + âm thanh; không bắn thêm OS notification.
      // Còn lại (tab ẩn/đóng, tab cũ không phản hồi, cửa sổ không focus) → OS notification.
      const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      const targets = clients.filter((client) => {
        if (client.visibilityState !== 'visible') return false
        return clientIsAdmin(client as WindowClient) === wantAdmin
      }) as WindowClient[]
      const delivery = await deliverPushToClients(targets, payload)
      if (delivery === 'focused') return
      await self.registration.showNotification(title, options)
    })(),
  )
})

self.addEventListener('notificationclick', (event: NotificationEvent) => {
  event.notification.close()
  const url = (event.notification.data as { url?: string })?.url || '/'

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      // Nếu đã có tab mở thì focus, không mở tab mới.
      for (const client of clients) {
        if (client.url.includes(self.location.origin) && 'focus' in client) {
          void client.focus()
          if ('navigate' in client) void (client as WindowClient).navigate(url)
          return
        }
      }
      // Chưa có tab → mở mới.
      if (self.clients.openWindow) {
        return self.clients.openWindow(url)
      }
      return undefined
    }),
  )
})
