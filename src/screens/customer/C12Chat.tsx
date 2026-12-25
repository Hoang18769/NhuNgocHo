import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowLeft, Loader2, MessageSquareText, Send, Store, X } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { CustomerPage } from './CustomerScreenUI'
import { ensureConversation, fetchMessages, sendCustomerMessage, ensureGuestConversation, fetchGuestMessages, sendGuestMessage, getGuestToken, fetchCustomerMessageRefs } from '@/data/customerActivity'
import type { Conversation, Message, MessageRef } from '@/data/customerActivity'
import { getCurrentCustomer } from '@/data/customerAuth'
import { fetchCustomerOrderById, fetchOrderByPublicId } from '@/data/customerOrders'
import type { CustomerOrder } from '@/data/customerOrders'
import { friendlyDataError } from '@/lib/errors'
import { notifyError } from '@/lib/notify'
import { supabase } from '@/lib/supabase'
import { formatTime } from '@/lib/datetime'

const GUEST_NOTICE_KEY = 'nhungocho.chatGuestNoticeDismissed'

function readGuestNoticeDismissed(): boolean {
  try {
    return sessionStorage.getItem(GUEST_NOTICE_KEY) === '1'
  } catch {
    return false
  }
}

/**
 * C-12 — Chat với quán (FR-21, BR-53/BR-55).
 *
 * Đọc/ghi thật vào `conversations` + `messages`, và nghe realtime để tin của quán
 * hiện ngay. Không có tin mẫu: khách mới mở lần đầu sẽ thấy hội thoại trống.
 */
export function C12Chat() {
  const [conversation, setConversation] = useState<Conversation | null>(null)
  const [messages, setMessages] = useState<Message[]>([])
  const [state, setState] = useState<'loading' | 'guest' | 'error' | 'ready'>('loading')
  const [error, setError] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [guestNoticeHidden, setGuestNoticeHidden] = useState(readGuestNoticeDismissed)
  const endRef = useRef<HTMLDivElement | null>(null)
  const messagesRef = useRef<HTMLDivElement | null>(null)
  const stickToBottomRef = useRef(true)
  // Bỏ qua scroll do chính layout đổi (ẩn/hiện header) hoặc auto-scroll gây ra.
  const suppressChromeUntilRef = useRef(0)
  // Hội thoại vừa tải xong: luôn cuộn xuống tin mới nhất thay vì đứng ở tin đầu.
  const lastScrollContextRef = useRef<number | null>(null)

  const [isGuest, setIsGuest] = useState(false)
  const [guestToken, setGuestToken] = useState<string | null>(null)
  const [searchParams] = useSearchParams()
  const orderParam = searchParams.get('order')
  const [orderRef, setOrderRef] = useState<{ id: number; code: string } | null>(null)
  const [messageRefs, setMessageRefs] = useState<MessageRef[]>([])
  const [orderDetails, setOrderDetails] = useState<Record<number, CustomerOrder | null>>({})
  const fetchedOrdersRef = useRef<Set<number>>(new Set())

  function dismissGuestNotice() {
    setGuestNoticeHidden(true)
    try {
      // Ẩn trong phiên đang xem; đóng trình duyệt / mở lại web thì hiện lại.
      sessionStorage.setItem(GUEST_NOTICE_KEY, '1')
    } catch {
      // Trình duyệt chặn sessionStorage: vẫn ẩn trong phiên này.
    }
  }

  const load = useCallback(async () => {
    setState('loading')
    setError(null)
    try {
      const customer = await getCurrentCustomer()
      if (!customer) {
        // Vãng lai: dùng guest_token để chat tạm (tin nhắn tự xoá sau 24h).
        const token = getGuestToken()
        setGuestToken(token)
        setIsGuest(true)
        const conv = await ensureGuestConversation()
        setConversation(conv)
        setMessages(await fetchGuestMessages(token))
        setState('ready')
        return
      }
      setIsGuest(false)
      setGuestToken(null)
      const conv = await ensureConversation()
      setConversation(conv)
      const msgs = await fetchMessages(conv.id)
      setMessages(msgs)
      try {
        setMessageRefs(await fetchCustomerMessageRefs(conv.id))
      } catch {
        setMessageRefs([])
      }
      setState('ready')
    } catch (err) {
      { const msg = friendlyDataError(err); setError(msg); notifyError(msg) }
      setState('error')
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (!orderParam) {
      setOrderRef(null)
      return
    }
    let cancelled = false
    fetchOrderByPublicId(orderParam)
      .then((order) => {
        if (cancelled || !order) return
        setOrderRef({ id: order.id, code: order.code })
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [orderParam])

  useEffect(() => {
    const ids = Array.from(
      new Set(messageRefs.map((r) => r.order_id).filter((id): id is number => id != null)),
    )
    const missing = ids.filter((id) => !fetchedOrdersRef.current.has(id))
    if (missing.length === 0) return
    for (const id of missing) {
      fetchedOrdersRef.current.add(id)
      fetchCustomerOrderById(id)
        .then((order) => {
          if (!order) return
          setOrderDetails((prev) => ({ ...prev, [id]: order }))
        })
        .catch(() => {
          setOrderDetails((prev) => ({ ...prev, [id]: null }))
        })
    }
  }, [messageRefs])

  useEffect(() => {
    if (!conversation || isGuest) return
    fetchCustomerMessageRefs(conversation.id)
      .then(setMessageRefs)
      .catch(() => {})
  }, [conversation, messages, isGuest])


  // Polling cho vãng lai (Realtime không hoạt động vì RLS chặn anon).
  useEffect(() => {
    if (!isGuest || !guestToken) return
    const interval = setInterval(async () => {
      try {
        const msgs = await fetchGuestMessages(guestToken)
        setMessages(msgs)
      } catch {
        // Bỏ qua lỗi polling
      }
    }, 2000)
    return () => clearInterval(interval)
  }, [isGuest, guestToken])
  useEffect(() => {
    if (!conversation || isGuest) return
    const channel = supabase
      .channel(`chat-${conversation.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `conversation_id=eq.${conversation.id}` },
        (payload) => {
          const row = payload.new as Message
          setMessages((rows) => (rows.some((item) => item.id === row.id) ? rows : [...rows, row]))
          // Thông báo (in-app/sound hoặc OS push) do CustomerLayout xử lý global.
        },
      )
      .subscribe()
    return () => {
      void supabase.removeChannel(channel)
    }
  }, [conversation, isGuest])

  // Cuộn xuống tin mới nhất khi tải xong / có tin mới. Dùng layout effect để chạy
  // trước khi paint, sau khi DOM đã render đủ tin (kể cả lúc state chuyển 'ready'),
  // tránh trường hợp cuộn lúc còn màn loading rồi đứng ở tin cũ nhất.
  useLayoutEffect(() => {
    if (state !== 'ready' || !conversation) {
      lastScrollContextRef.current = null
      return
    }
    const el = messagesRef.current
    if (!el) return
    const contextKey = conversation.id
    const contextChanged = lastScrollContextRef.current !== contextKey
    if (contextChanged) {
      lastScrollContextRef.current = contextKey
      stickToBottomRef.current = true
    }
    if (!stickToBottomRef.current) return
    const maxTop = el.scrollHeight - el.clientHeight
    if (maxTop <= 0) return
    // Polling vãng lai trả lại cùng danh sách: đã ở đáy thì không đụng tới
    // scroll (tránh mở cửa sổ bỏ qua ẩn/hiện header mỗi 2 giây).
    if (!contextChanged && el.scrollTop >= maxTop - 1) return
    suppressChromeUntilRef.current = performance.now() + 400
    // Chỉ cuộn khung tin nhắn, không dùng scrollIntoView (tránh cuộn cả trang).
    el.scrollTop = el.scrollHeight
  }, [messages, state, conversation])

  useEffect(() => {
    const el = messagesRef.current
    if (!el) return
    stickToBottomRef.current = true
    const onScroll = () => {
      const nearBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 80
      stickToBottomRef.current = nearBottom
    }
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => el.removeEventListener('scroll', onScroll)
  }, [])

  // Ẩn header + bottom-nav khi cuộn xuống, hiện lại khi cuộn lên (mobile).
  useEffect(() => {
    const el = messagesRef.current
    if (!el) return
    let lastY = el.scrollTop
    let hidden = false
    let ticking = false
    const emit = (next: boolean) => {
      if (next === hidden) return
      hidden = next
      // Header có transition 220ms làm đổi chiều cao khung chat; chốt cửa sổ
      // bỏ qua để scroll sinh ra từ layout không kích hoạt ẩn/hiện vòng lặp.
      suppressChromeUntilRef.current = performance.now() + 450
      window.dispatchEvent(new CustomEvent('chat-chrome', { detail: { hidden: next } }))
    }
    const onScroll = () => {
      if (ticking) return
      ticking = true
      requestAnimationFrame(() => {
        ticking = false
        const y = el.scrollTop
        if (performance.now() < suppressChromeUntilRef.current) {
          lastY = y
          return
        }
        if (el.scrollHeight <= el.clientHeight + 4) {
          lastY = y
          emit(false)
          return
        }
        const delta = y - lastY
        if (y <= 4) {
          emit(false)
        } else if (delta > 24 && y > 48) {
          emit(true)
        } else if (delta < -16) {
          emit(false)
        }
        lastY = y
      })
    }
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      el.removeEventListener('scroll', onScroll)
      window.dispatchEvent(new CustomEvent('chat-chrome', { detail: { hidden: false } }))
    }
  }, [])

  async function send(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault()
    const text = draft.trim()
    if (!text || !conversation) return

    setSending(true)
    setError(null)
    try {
      if (isGuest && guestToken) {
        await sendGuestMessage(guestToken, text)
        setMessages(await fetchGuestMessages(guestToken))
      } else {
        await sendCustomerMessage(conversation.id, text, orderRef?.id ?? undefined)
        setDraft('')
        setMessages(await fetchMessages(conversation.id))
      }
      setDraft('')
      // Realtime sẽ đẩy tin về; tải lại phòng khi kênh chưa kịp nối.
      if (isGuest && guestToken) {
        setMessages(await fetchGuestMessages(guestToken))
      } else {
        setMessages(await fetchMessages(conversation.id))
      }
    } catch (err) {
      { const msg = friendlyDataError(err); setError(msg); notifyError(msg) }
    } finally {
      setSending(false)
    }
  }

  // (Guest mode now goes to 'ready' with a notice; no separate 'guest' state.)
  if (state === 'guest') {
    return null
  }

  return (
    <CustomerPage title="Trò chuyện với quán" description="Nhắn cho Như Ngọc Hồ nếu bạn cần hỗ trợ về món ăn hoặc đơn hàng." eyebrow="Hỗ trợ khách hàng">
      {error ? <p className="customer-form-message" role="alert">{error}</p> : null}

      <section className="customer-chat" aria-label="Cuộc trò chuyện với quán">
        <header className="customer-chat__header">
          <Link to="/orders" className="customer-chat__back" aria-label="Quay lại đơn hàng">
            <ArrowLeft aria-hidden="true" />
          </Link>
          <span className="customer-chat__avatar"><Store aria-hidden="true" /></span>
          <div>
            <strong>Như Ngọc Hồ</strong>
            <span><i aria-hidden="true" /> Thường phản hồi trong vài phút</span>
          </div>
        </header>

        <div ref={messagesRef} className="customer-chat__messages" aria-live="polite">
          {isGuest && !guestNoticeHidden ? (
            <div className="customer-chat__guest-note" role="note">
              <p>
                Bạn đang chat với tư cách vãng lai. Tin nhắn tự xoá sau 24 giờ.{' '}
                <Link to="/notifications">Bật thông báo</Link> để nhận tin quán trả lời khi không mở ứng dụng.{' '}
                <Link to="/login?returnTo=/chat">Đăng nhập</Link> để giữ lịch sử.
              </p>
              <button
                type="button"
                className="customer-chat__guest-note-close"
                aria-label="Ẩn thông báo chat vãng lai"
                onClick={dismissGuestNotice}
              >
                <X aria-hidden="true" />
              </button>
            </div>
          ) : null}
          {state === 'loading' ? (
            <div className="customer-empty-state">
              <Loader2 aria-hidden="true" className="spin" />
              <strong>Đang tải…</strong>
            </div>
          ) : state === 'error' ? (
            <div className="customer-empty-state">
              <strong>Chưa mở được cuộc trò chuyện</strong>
              <button type="button" className="button button--secondary" onClick={() => void load()}>Thử lại</button>
            </div>
          ) : messages.length === 0 ? (
            <div className="customer-empty-state">
              <MessageSquareText aria-hidden="true" />
              <strong>Chưa có tin nhắn</strong>
              <p>Nhắn cho quán nếu bạn cần hỗ trợ về món hoặc đơn hàng.</p>
            </div>
          ) : (
            messages.map((message) => {
              return (
              <article
                className={`customer-message customer-message--${message.sender === 'customer' ? 'guest' : 'shop'}${message.kind === 'proposal' ? ' customer-message--proposal' : ''}`}
                key={message.id}
              >
                {message.sender !== 'customer' ? <span className="customer-message__sender">Quán</span> : null}
                {message.kind === 'proposal' ? (
                  <>
                    <p className="customer-message__proposal-title">Đề xuất từ quán</p>
                    <p>{message.body}</p>
                    {message.proposal_id ? (
                      <div className="customer-message__proposal-actions">
                        <Link to={`/o/${message.proposal_id}`} className="button button--primary button--sm">
                          Xem và phản hồi
                        </Link>
                      </div>
                    ) : null}
                  </>
                ) : (
                  <p>{message.body}</p>
                )}
                {(() => {
                  const refs = messageRefs.filter((r) => r.message_id === message.id)
                  if (refs.length === 0) return null
                  return (
                    <div style={{ marginTop: '0.35rem', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                      {refs.map((ref) => {
                        const order = ref.order_id != null ? orderDetails[ref.order_id] : null
                        if (ref.order_id != null) {
                          return (
                            <div
                              key={ref.id}
                              style={{
                                padding: '0.4rem 0.5rem',
                                borderRadius: '8px',
                                background: 'var(--color-surface-muted)',
                                border: '1px solid var(--color-border)',
                                fontSize: '0.75rem',
                              }}
                            >
                              <div style={{ fontWeight: 600 }}>
                                Đơn #{order?.code ?? ref.order_id}
                                {order?.status ? ` · ${order.status}` : ''}
                              </div>
                              {order ? (
                                <>
                                  {order.items?.length ? (
                                    <ul style={{ margin: '0.25rem 0 0', paddingLeft: '1rem', listStyle: 'disc' }}>
                                      {order.items.map((it) => (
                                        <li key={it.id}>
                                          {it.quantity}× {it.productName}
                                          {' — '}
                                          {Number(it.lineTotal ?? 0).toLocaleString('vi-VN')}đ
                                        </li>
                                      ))}
                                    </ul>
                                  ) : null}
                                  {order.note ? (
                                    <div style={{ marginTop: '0.25rem' }}>Ghi chú: {order.note}</div>
                                  ) : null}
                                  {order.total != null ? (
                                    <div style={{ marginTop: '0.25rem', fontWeight: 600 }}>
                                      Tổng: {Number(order.total).toLocaleString('vi-VN')}đ
                                    </div>
                                  ) : null}
                                </>
                              ) : (
                                <div style={{ marginTop: '0.25rem', opacity: 0.7 }}>Đang tải chi tiết đơn…</div>
                              )}
                              {ref.note ? (
                                <div style={{ marginTop: '0.25rem', fontStyle: 'italic' }}>{ref.note}</div>
                              ) : null}
                            </div>
                          )
                        }
                        return null
                      })}
                    </div>
                  )
                })()}
                <time>{formatTime(message.created_at)}</time>
              </article>
              )
            })
          )}
          <div ref={endRef} />
        </div>

        <form className="customer-chat__composer" onSubmit={send}>
          <label className="sr-only" htmlFor="customer-chat-message">Tin nhắn của bạn</label>
          <textarea
            id="customer-chat-message"
            rows={1}
            maxLength={1000}
            value={draft}
            disabled={state !== 'ready'}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (
                event.key === 'Enter' &&
                !event.shiftKey &&
                !event.nativeEvent.isComposing &&
                event.keyCode !== 229
              ) {
                event.preventDefault()
                void send()
              }
            }}
            placeholder="Viết tin nhắn…"
          />
          <button
            type="submit"
            className="customer-chat__send"
            aria-label="Gửi tin nhắn"
            disabled={!draft.trim() || sending || state !== 'ready'}
          >
            <Send aria-hidden="true" />
          </button>
        </form>
      </section>
    </CustomerPage>
  )
}
