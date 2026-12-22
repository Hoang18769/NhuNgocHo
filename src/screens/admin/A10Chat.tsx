import { useEffect, useState, useRef } from 'react'
import { ChevronLeft, Send } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { friendlyDataError } from '@/lib/errors'
import { ScreenState } from '@/components/ScreenState'
import { AdminPageHeader } from '@/components/admin/AdminPageHeader'
import { supabase } from '@/lib/supabase'
import { adminMarkConversationRead, adminReply } from '@/data/orders'
import { formatDateTime } from '@/lib/datetime'
import { playNewOrderSound } from '@/features/admin/useAdminRealtime'
import { handleTabListKeyDown } from '@/features/admin/useDialogKeyboard'
import { toast } from 'sonner'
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
  const [searchParams] = useSearchParams()
  /** A-09 mở thẳng một hội thoại bằng `/admin/chat?c=<id>`. */
  const requestedConversation = Number(searchParams.get('c')) || null
  const [state, setState] = useState<'loading' | 'error' | 'empty' | 'success'>('loading')
  const [error, setError] = useState<string | null>(null)
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [activeId, setActiveId] = useState<number | null>(null)
  const [view, setView] = useState<'list' | 'conversation'>('list')
  const [messages, setMessages] = useState<Message[]>([])
  const [messageRefs, setMessageRefs] = useState<MessageRef[]>([])
  const [loadedFor, setLoadedFor] = useState<{ id: number; key: number } | null>(null)
  const [loadError, setLoadError] = useState<{ id: number; key: number; message: string } | null>(null)
  const [sendError, setSendError] = useState<{ id: number; message: string } | null>(null)
  const [body, setBody] = useState('')
  const [sending, setSending] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const messagesRef = useRef<HTMLDivElement>(null)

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
        if (data.length > 0 && activeId === null) {
          // Mở từ A-09 (?c=<id>) thì chọn đúng hội thoại đó, không chọn hội thoại đầu.
          const requested = requestedConversation
            ? data.find((conv) => conv.id === requestedConversation)?.id
            : undefined
          setActiveId(requested ?? data[0]?.id ?? null)
          if (requested) setView('conversation')
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setState('error')
        setError(friendlyDataError(err))
      })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadKey])

  // Âm thanh + toast khi có tin nhắn ở hội thoại KHÁC hội thoại đang mở.
  useEffect(() => {
    const lastNotified = new Map<number, number>()
    const channel = supabase
      .channel('admin-chat-global')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages' },
        (payload) => {
          const msg = payload.new as Message
          if (msg.sender !== 'customer') return
          const convId = msg.conversation_id
          if (convId === activeId) return
          const now = Date.now()
          const last = lastNotified.get(convId) ?? 0
          if (now - last < 2000) return
          lastNotified.set(convId, now)
          playNewOrderSound()
          const conv = conversations.find((c) => c.id === convId)
          const who = conv
            ? (conv.customer_id ? `Khách #${conv.customer_id}` : 'Vãng lai')
            : 'Khách'
          toast('Tin nhắn mới', {
            description: `${who}: ${msg.body.slice(0, 80)}`,
            action: {
              label: 'Xem',
              onClick: () => {
                setActiveId(convId)
                setView('conversation')
              },
            },
            duration: 5000,
          })
        },
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'conversations' },
        (payload) => {
          const conv = payload.new as Conversation
          playNewOrderSound()
          toast('Hội thoại mới', {
            description: conv.customer_id ? `Khách #${conv.customer_id}` : 'Vãng lai',
            action: {
              label: 'Xem',
              onClick: () => {
                setActiveId(conv.id)
                setView('conversation')
              },
            },
            duration: 5000,
          })
          void fetchConversations().then((data) => setConversations(data)).catch(() => {})
        },
      )
      .subscribe()
    return () => { void supabase.removeChannel(channel) }
  }, [activeId, conversations])

  // Tải tin nhắn + refs khi đổi hội thoại. Trạng thái "đang tải" suy ra từ
  // loadedFor nên tin của hội thoại trước không hiện thoáng qua trong lúc chờ.
  useEffect(() => {
    if (activeId === null) return
    let cancelled = false
    Promise.all([fetchMessages(activeId), fetchMessageRefs(activeId)])
      .then(([msgs, refs]) => {
        if (cancelled) return
        setMessages(msgs)
        setMessageRefs(refs)
        setLoadedFor({ id: activeId, key: reloadKey })
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setLoadError({ id: activeId, key: reloadKey, message: friendlyDataError(err) })
        setLoadedFor({ id: activeId, key: reloadKey })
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

  // Cuộn xuống tin mới nhất khi mở hội thoại hoặc có tin mới. Cuộn thẳng
  // container (không dùng scrollIntoView mượt) để không bị huỷ khi khung đổi
  // kích thước lúc chuyển từ danh sách sang hội thoại.
  useEffect(() => {
    if (view !== 'conversation') return
    const el = messagesRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages, view, activeId])

  async function send() {
    if (!body.trim() || activeId === null) return
    setSendError(null)
    setSending(true)
    try {
      await adminReply(activeId, body.trim())
      setBody('')
      // Realtime sẽ tự thêm tin mới; không cần reload
    } catch (err) {
      setSendError({ id: activeId, message: friendlyDataError(err) })
    } finally {
      setSending(false)
    }
  }

  const activeConv = conversations.find((c) => c.id === activeId)
  const recentConversations = conversations.slice(0, 5)
  // Chỉ hiện tin của hội thoại đang mở; dữ liệu cũ không kịp xoá cũng không lộ.
  const activeMessages = activeId === null ? [] : messages.filter((m) => m.conversation_id === activeId)
  const messagesLoaded = activeId !== null && loadedFor?.id === activeId && loadedFor.key === reloadKey
  const messagesLoading = activeId !== null && !messagesLoaded
  const messageError =
    (activeId !== null && loadError?.id === activeId && loadError.key === reloadKey ? loadError.message : null) ??
    (activeId !== null && sendError?.id === activeId ? sendError.message : null)

  function openConversation(id: number) {
    setActiveId(id)
    setView('conversation')
  }

  return (
    <section className="admin-page" aria-labelledby="admin-page-title">
      <AdminPageHeader
        title={
          view === 'conversation' && activeConv ? (
            <span>
              {activeConv.customer_id ? `Khách #${activeConv.customer_id}` : 'Vãng lai'}
              {activeConv.guest_token ? ' (tạm 24 giờ)' : ''}
            </span>
          ) : undefined
        }
      />

      <div className="admin-panel admin-chat-panel" data-view={view}>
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
                className={
                  conversation.id === activeId
                    ? 'admin-row admin-chat-list__row active'
                    : 'admin-row admin-chat-list__row'
                }
                onClick={() => {
                  setActiveId(conversation.id)
                  setView('conversation')
                }}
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
              {/* Hàng trên cùng: nút back + chuyển nhanh 5 đoạn gần nhất */}
              <div
                className="admin-chat-recent"
                role="tablist"
                aria-label="Đoạn chat gần đây"
                onKeyDown={handleTabListKeyDown}
              >
                <button
                  type="button"
                  className="admin-chat-recent__back"
                  onClick={() => setView('list')}
                  aria-label="Quay lại danh sách hội thoại"
                >
                  <ChevronLeft aria-hidden="true" />
                </button>
                {recentConversations.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    role="tab"
                    aria-selected={c.id === activeId}
                    tabIndex={c.id === activeId ? 0 : -1}
                    className={`admin-chat-recent__chip${c.id === activeId ? ' active' : ''}`}
                    onClick={() => openConversation(c.id)}
                  >
                    <span className="admin-chat-recent__name">
                      {c.customer_id ? `Khách #${c.customer_id}` : 'Vãng lai'}
                    </span>
                    {isUnread(c) ? <span className="admin-chat-recent__dot" /> : null}
                  </button>
                ))}
              </div>

              {/* Tin nhắn */}
              <div className="admin-chat-thread__messages" ref={messagesRef} aria-busy={messagesLoading}>
                {messagesLoading ? (
                  <div className="admin-chat-thread__loading">
                    <ScreenState state="loading" loadingLabel="Đang tải tin nhắn…" />
                  </div>
                ) : (
                  <>
                    {messageError ? <p className="admin-error">{messageError}</p> : null}
                    {activeMessages.length === 0 ? (
                      <p className="admin-field__hint">Chưa có tin nhắn.</p>
                    ) : (
                      activeMessages.map((message) => {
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
                  </>
                )}
              </div>

              {/* Ô soạn tin: input và nút gửi cùng một hàng, nút là icon. */}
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
                <button
                  type="button"
                  className="admin-chat-send"
                  disabled={sending || !body.trim()}
                  onClick={() => void send()}
                  aria-label={sending ? 'Đang gửi tin nhắn' : 'Gửi tin nhắn'}
                  aria-busy={sending}
                >
                  <Send aria-hidden="true" />
                </button>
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
