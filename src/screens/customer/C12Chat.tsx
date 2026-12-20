import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowLeft, Loader2, MessageSquareText, Send, Store, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { CustomerPage } from './CustomerScreenUI'
import { ensureConversation, fetchMessages, sendCustomerMessage, ensureGuestConversation, fetchGuestMessages, sendGuestMessage, getGuestToken } from '@/data/customerActivity'
import type { Conversation, Message } from '@/data/customerActivity'
import { getCurrentCustomer } from '@/data/customerAuth'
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

  const [isGuest, setIsGuest] = useState(false)
  const [guestToken, setGuestToken] = useState<string | null>(null)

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
      setMessages(await fetchMessages(conv.id))
      setState('ready')
    } catch (err) {
      { const msg = friendlyDataError(err); setError(msg); notifyError(msg) }
      setState('error')
    }
  }, [])

  useEffect(() => {
    if ('Notification' in window && Notification.permission === 'default') {
      void Notification.requestPermission()
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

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
    }, 5000)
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
          // Hiện thông báo nếu tab không focus và tin từ quán
          if (row.sender === 'staff' && document.hidden && 'Notification' in window && Notification.permission === 'granted') {
            new Notification('Quán trả lời', {
              body: row.body.slice(0, 100),
              icon: '/icons/icon.svg',
              tag: `chat-${conversation.id}`,
            })
          }
        },
      )
      .subscribe()
    return () => {
      void supabase.removeChannel(channel)
    }
  }, [conversation, isGuest])

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const text = draft.trim()
    if (!text || !conversation) return

    setSending(true)
    setError(null)
    try {
      if (isGuest && guestToken) {
        await sendGuestMessage(guestToken, text)
        setMessages(await fetchGuestMessages(guestToken))
      } else {
        await sendCustomerMessage(conversation.id, text)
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

        <div className="customer-chat__messages" aria-live="polite">
          {isGuest && !guestNoticeHidden ? (
            <div className="customer-chat__guest-note" role="note">
              <p>
                Bạn đang chat với tư cách vãng lai. Tin nhắn tự xoá sau 24 giờ.{' '}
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
            messages.map((message) => (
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
                <time>{formatTime(message.created_at)}</time>
              </article>
            ))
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
