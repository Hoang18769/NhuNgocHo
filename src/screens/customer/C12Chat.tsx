import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowLeft, Loader2, MessageSquareText, Send, Store } from 'lucide-react'
import { Link } from 'react-router-dom'
import { CustomerPage } from './CustomerScreenUI'
import { ensureConversation, fetchMessages, sendCustomerMessage } from '@/data/customerActivity'
import type { Conversation, Message } from '@/data/customerActivity'
import { getCurrentCustomer } from '@/data/customerAuth'
import { friendlyDataError } from '@/lib/errors'
import { notifyError } from '@/lib/notify'
import { supabase } from '@/lib/supabase'
import { formatTime } from '@/lib/datetime'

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
  const endRef = useRef<HTMLDivElement | null>(null)

  const load = useCallback(async () => {
    setState('loading')
    setError(null)
    try {
      const customer = await getCurrentCustomer()
      if (!customer) {
        setState('guest')
        return
      }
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
    void load()
  }, [load])

  // BR-57: cập nhật thời gian thực khi đang mở trang.
  useEffect(() => {
    if (!conversation) return
    const channel = supabase
      .channel(`chat-${conversation.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `conversation_id=eq.${conversation.id}` },
        (payload) => {
          const row = payload.new as Message
          setMessages((rows) => (rows.some((item) => item.id === row.id) ? rows : [...rows, row]))
        },
      )
      .subscribe()
    return () => {
      void supabase.removeChannel(channel)
    }
  }, [conversation])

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
      await sendCustomerMessage(conversation.id, text)
      setDraft('')
      // Realtime sẽ đẩy tin về; tải lại phòng khi kênh chưa kịp nối.
      setMessages(await fetchMessages(conversation.id))
    } catch (err) {
      { const msg = friendlyDataError(err); setError(msg); notifyError(msg) }
    } finally {
      setSending(false)
    }
  }

  if (state === 'guest') {
    return (
      <CustomerPage title="Trò chuyện với quán" description="Nhắn cho Như Ngọc Hồ nếu bạn cần hỗ trợ về món ăn hoặc đơn hàng." eyebrow="Hỗ trợ khách hàng">
        <section className="customer-chat">
          <div className="customer-empty-state">
            <MessageSquareText aria-hidden="true" />
            <strong>Đăng nhập để nhắn cho quán</strong>
            <p>Quán trả lời bạn ngay trong trang này.</p>
            <Link to="/login?returnTo=/chat" className="button button--primary">Đăng nhập</Link>
          </div>
        </section>
      </CustomerPage>
    )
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
                className={`customer-message customer-message--${message.sender === 'customer' ? 'guest' : 'shop'}`}
                key={message.id}
              >
                {message.sender !== 'customer' ? <span className="customer-message__sender">Quán</span> : null}
                <p>{message.body}</p>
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
          <span className="customer-chat__counter">{draft.length}/1000</span>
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
