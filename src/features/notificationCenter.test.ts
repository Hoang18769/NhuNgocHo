import { afterEach, describe, expect, it, vi } from 'vitest'
import { subscribeServiceWorkerPush } from './notificationCenter'

type Listener = (event: MessageEvent) => void

describe('subscribeServiceWorkerPush', () => {
  afterEach(() => {
    delete (navigator as unknown as { serviceWorker?: unknown }).serviceWorker
  })

  it('gọi handler và gửi ack kèm trạng thái focus cho service worker', () => {
    let listener: Listener | null = null
    const removeEventListener = vi.fn()
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {
        addEventListener: (_type: string, fn: Listener) => {
          listener = fn
        },
        removeEventListener,
      },
    })

    const handler = vi.fn()
    const unsubscribe = subscribeServiceWorkerPush(handler)
    expect(listener).not.toBeNull()

    const port = { postMessage: vi.fn() }
    const event = {
      data: {
        type: 'nhungocho-push',
        payload: { title: 'Đơn mới', body: 'Đơn #1 vừa được đặt.' },
        deliveryId: 'delivery-1',
      },
      ports: [port],
    } as unknown as MessageEvent

    listener!(event)

    expect(handler).toHaveBeenCalledWith({
      title: 'Đơn mới',
      body: 'Đơn #1 vừa được đặt.',
    })
    expect(port.postMessage).toHaveBeenCalledWith({
      type: 'nhungocho-push-ack',
      deliveryId: 'delivery-1',
      focused: expect.any(Boolean),
    })

    unsubscribe()
    expect(removeEventListener).toHaveBeenCalledWith('message', expect.any(Function))
  })
})
