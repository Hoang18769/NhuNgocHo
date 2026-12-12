import { useEffect, useState, useRef } from 'react'
import { ChevronLeft } from 'lucide-react'
import { friendlyDataError } from '@/lib/errors'
import { ScreenState } from '@/components/ScreenState'
import { AdminPageHeader } from '@/components/admin/AdminPageHeader'
import { supabase } from '@/lib/supabase'
import { adminMarkConversationRead, adminReply } from '@/data/orders'
import { formatDateTime } from '@/lib/datetime'
import type { Database } from '@/types/database'

type Conversation = Database['public']['Tables']['conversations']['Row']
type Message = Database['public']['Tables']['messages']['Row']
type MessageRef = Database['public']['Tables']['message_refs']['Row']

async function fetchConversations(): Promise<Conversation[]> {
  const { data, error } = await supabase
    .from('conversations')
    .select('*')
    .order('last_message_at', { ascending: false })
    .limit(100)
  if (error) throw new Error(error.message)
  return data ?? []
}

async function fetchMessages(conversationId: number): Promise<Message[]> {
  const { data, error } = await supabase
    .from('messages')
    .select('*')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: true })
    .limit(200)
  if (error) throw new Error(error.message)
  return data ?? []
}

async function fetchMessageRefs(conversationId: number): Promise<MessageRef[]> {
  const { data: msgs } = await supabase
    .from('messages')
    .select('id')
    .eq('conversation_id', conversationId)
  const ids = (msgs ?? []).map((m) => m.id)
  if (ids.length === 0) return []
  const { data, error } = await supabase
    .from('message_refs')
    .select('*')
    .in('message_id', ids)
  if (error) throw new Error(error.message)
  return data ?? []
}

function isUnread(conv: Conversation): boolean {
  if (!conv.admin_last_read_at) return true
  return new Date(conv.last_message_at) > new Date(conv.admin_last_read_at)
}

/** A-10 — Chat (/admin/chat). Messenger-style: danh sách hội thoại + hội thoại đang chọn. */
export function A10Chat() {
  const [state, setState] = useState<'loading' | 'error' | 'empty' | 'success'>('loading')
  const [error, setError] = useState<string | null>(null)
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [activeId, setActiveId] = useState<number | null>(null)
  const [mobileView, setMobileView] = useState<'list' | 'conversation'>('list')
  const [messages, setMessages] = useState<Message[]>([])
  const [messageRefs, setMessageRefs] = useState<MessageRef[]>([])
  const [messageError, setMessageError] = useState<string | null>(null)
  const [body, setBody] = useState('')
  const [isGoodExample, setIsGoodExample] = useState(false)
  const [sending, setSending] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const messagesEndRef = useRef<HTMLDivElement>(null)

  // Xin quyền thông báo khi mở trang chat
  useEffect(() => {
    if ('Notification' in window && Notification.permission === 'default') {
      void Notification.requestPermission()
    }
  }, [])

  // Tải danh sách hội thoại
  useEffect(() => {
    let cancelled = false
    fetchConversations()
      .then((data) => {
        if (cancelled) return
        setConversations(data)
        setState(data.length === 0 ? 'empty' : 'success')
        if (data.length > 0 && activeId === null) setActiveId(data[0]?.id ?? null)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setState('error')
        setError(friendlyDataError(err))
      })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadKey])

  // Tải tin nhắn + refs khi đổi hội thoại
  useEffect(() => {
    if (activeId === null) return
    let cancelled = false
    Promise.all([fetchMessages(activeId), fetchMessageRefs(activeId)])
      .then(([msgs, refs]) => {
        if (cancelled) return
        setMessages(msgs)
        setMessageRefs(refs)
      })
      .catch((err: unknown) => {
        if (!cancelled) setMessageError(friendlyDataError(err))
      })
    void adminMarkConversationRead(activeId).catch(() => {})
    return () => { cancelled = true }
  }, [activeId, reloadKey])

  // Realtime: lắng nghe tin nhắn mới trong hội thoại đang xem
  useEffect(() => {
    if (activeId === null) return
    const channel = supabase
      .channel(`admin-chat-${activeId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `conversation_id=eq.${activeId}` },
        (payload) => {
          const newMsg = payload.new as Message
          setMessages((prev) => {
            if (prev.some((m) => m.id === newMsg.id)) return prev
            return [...prev, newMsg]
          })
          // Hiện thông báo nếu tab không focus
          if (document.hidden && 'Notification' in window && Notification.permission === 'granted') {
            new Notification('Tin nhắn mới', {
              body: newMsg.body.slice(0, 100),
              icon: '/icons/icon.svg',
              tag: `chat-${activeId}`,
            })
          }
        },
      )
      .subscribe()
    return () => { void supabase.removeChannel(channel) }
  }, [activeId])

  // Realtime: lắng nghe thay đổi conversations (tin mới, thứ tự, chưa đọc)
  useEffect(() => {
    const channel = supabase
      .channel('admin-conversations')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'conversations' },
        () => {
          // Reload danh sách hội thoại khi có thay đổi
          void fetchConversations().then((data) => setConversations(data)).catch(() => {})
        },
      )
      .subscribe()
    return () => { void supabase.removeChannel(channel) }
  }, [])

  // Auto-scroll xuống cuối khi có tin mới
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  async function send() {
    if (!body.trim() || activeId === null) return
    setMessageError(null)
    setSending(true)
    try {
      await adminReply(activeId, body.trim(), { isGoodExample })
      setBody('')
      setIsGoodExample(false)
      // Realtime sẽ tự thêm tin mới; không cần reload
    } catch (err) {
      setMessageError(friendlyDataError(err))
    } finally {
      setSending(false)
    }
  }

  const activeConv = conversations.find((c) => c.id === activeId)

  return (
    <section className="admin-page" aria-labelledby="admin-page-title">
      <AdminPageHeader />

      <div className="admin-panel admin-chat-panel" data-mobile-view={mobileView}>
        {/* Danh sách hội thoại (trái) */}
        <div className="admin-chat-list">
          <ScreenState
            state={state}
            errorMessage={error ?? 'Không tải được hội thoại.'}
            onRetry={() => setReloadKey((key) => key + 1)}
            emptyTitle="Chưa có hội thoại"
            emptyDescription="Tin nhắn của khách sẽ hiện ở đây."
          >
            {conversations.map((conversation) => (
              <button
                key={conversation.id}
                type="button"
                className={conversation.id === activeId ? 'admin-row admin-tab active' : 'admin-row admin-tab'}
                onClick={() => {
                  setActiveId(conversation.id)
                  setMobileView('conversation')
                }}
                style={{ justifyContent: 'flex-start', textAlign: 'left', width: '100%', border: 'none', borderBottom: '1px solid var(--color-border, #e5e7eb)', borderRadius: 0 }}
              >
                <span className="admin-row__main">
                  <span className="admin-row__title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    {conversation.customer_id ? `Khách #${conversation.customer_id}` : 'Vãng lai'}
                    {conversation.guest_token ? ' (tạm 24 giờ)' : ''}
                    {isUnread(conversation) ? (
                      <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#2563eb', display: 'inline-block' }} />
                    ) : null}
                  </span>
                  <span className="admin-row__meta">
                    {formatDateTime(conversation.last_message_at)}
                  </span>
                </span>
              </button>
            ))}
          </ScreenState>
        </div>

        {/* Hội thoại đang chọn (phải) */}
        <div className="admin-chat-thread">
          {activeConv ? (
            <>
              <div className="admin-chat-thread__header">
                <button
                  type="button"
                  className="button button--ghost admin-chat-back"
                  onClick={() => setMobileView('list')}
                  aria-label="Quay lại danh sách hội thoại"
                >
                  <ChevronLeft aria-hidden="true" />
                  Danh sách
                </button>
                <span>
                  {activeConv.customer_id ? `Khách #${activeConv.customer_id}` : 'Vãng lai'}
                  {activeConv.guest_token ? ' (tạm 24 giờ)' : ''}
                </span>
              </div>

              {/* Tin nhắn */}
              <div className="admin-chat-thread__messages">
                {messageError ? <p className="admin-error">{messageError}</p> : null}
                {messages.length === 0 ? (
                  <p className="admin-field__hint">Chưa có tin nhắn.</p>
                ) : (
                  messages.map((message) => {
                    const refs = messageRefs.filter((r) => r.message_id === message.id)
                    return (
                      <div
                        key={message.id}
                        style={{
                          display: 'flex',
                          justifyContent: message.sender === 'staff' ? 'flex-end' : 'flex-start',
                          marginBottom: '0.75rem',
                        }}
                      >
                        <div
                          style={{
                            maxWidth: '75%',
                            padding: '0.5rem 0.75rem',
                            borderRadius: '12px',
                            background: message.sender === 'staff' ? '#2563eb' : '#f3f4f6',
                            color: message.sender === 'staff' ? '#fff' : '#111',
                          }}
                        >
                          <div style={{ fontSize: '0.75rem', opacity: 0.7, marginBottom: '0.25rem' }}>
                            {message.sender === 'staff' ? 'Quán' : 'Khách'} · {formatDateTime(message.created_at)}
                            {message.is_good_example ? ' ★' : ''}
                          </div>
                          <div>{message.body}</div>
                          {refs.length > 0 ? (
                            <div style={{ marginTop: '0.25rem', fontSize: '0.75rem', opacity: 0.8 }}>
                              {refs.map((ref) => (
                                <span key={ref.id} style={{ marginRight: '0.25rem' }}>
                                  {ref.order_id ? `Đơn #${ref.order_id}` : ''}
                                  {ref.product_id ? `Món #${ref.product_id}` : ''}
                                  {ref.note ? ` — ${ref.note}` : ''}
                                </span>
                              ))}
                            </div>
                          ) : null}
                        </div>
                      </div>
                    )
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Input */}
              <div className="admin-chat-thread__composer">
                <textarea
                  className="admin-input admin-textarea--short"
                  value={body}
                  onChange={(event) => setBody(event.target.value)}
                  maxLength={1000}
                  placeholder="Trả lời khách…"
                  aria-label="Nội dung trả lời"
                  onKeyDown={(e) => {
                    if (
                      e.key === 'Enter' &&
                      !e.shiftKey &&
                      !e.nativeEvent.isComposing &&
                      e.keyCode !== 229
                    ) {
                      e.preventDefault()
                      void send()
                    }
                  }}
                />
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.5rem' }}>
                  <label className="admin-checkbox">
                    <input
                      type="checkbox"
                      checked={isGoodExample}
                      onChange={(event) => setIsGoodExample(event.target.checked)}
                    />
                    Câu trả lời mẫu
                  </label>
                  <button
                    type="button"
                    className="button button--primary"
                    disabled={sending || !body.trim()}
                    onClick={() => void send()}
                    style={{ marginLeft: 'auto' }}
                  >
                    {sending ? 'Đang gửi…' : 'Gửi'}
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#6b7280' }}>
              Chọn một hội thoại để xem tin nhắn
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
