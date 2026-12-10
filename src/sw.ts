/// <reference lib="webworker" />
import { precacheAndRoute, cleanupOutdatedCaches } from 'workbox-precaching'
import { clientsClaim } from 'workbox-core'

declare const self: ServiceWorkerGlobalScope

// Precache assets injected by vite-plugin-pwa (injectManifest mode).
precacheAndRoute(self.__WB_MANIFEST)
cleanupOutdatedCaches()

// Take control of all clients immediately.
self.skipWaiting()
clientsClaim()

// ---- FR-20: Web Push handler ----

interface PushPayload {
  title?: string
  body?: string
  url?: string
  tag?: string
  icon?: string
}

self.addEventListener('push', (event: PushEvent) => {
  let payload: PushPayload = {}
  try {
    payload = event.data ? (event.data.json() as PushPayload) : {}
  } catch {
    payload = { body: event.data?.text() ?? '' }
  }

  const title = payload.title || 'Như Ngọc Hồ'
  const options: NotificationOptions = {
    body: payload.body || 'Bạn có thông báo mới.',
    icon: payload.icon || '/icons/icon.svg',
    badge: '/icons/icon.svg',
    tag: payload.tag || 'nhungocho-notification',
    data: { url: payload.url || '/' },
    requireInteraction: false,
  }

  event.waitUntil(self.registration.showNotification(title, options))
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