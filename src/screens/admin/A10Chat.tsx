import { useEffect, useLayoutEffect, useState, useRef } from 'react'
import { ChevronLeft, Send } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { friendlyDataError } from '@/lib/errors'
import { ScreenState } from '@/components/ScreenState'
import { AdminPageHeader } from '@/components/admin/AdminPageHeader'
import { supabase } from '@/lib/supabase'
import {
  adminMarkConversationRead,
  adminReply,
  ensureOrderConversation,
  fetchOrder,
  findOrderConversation,
  orderChatContact,
} from '@/data/orders'
import type { OrderChatContact, OrderDetail } from '@/data/orders'
import { formatDateTime } from '@/lib/datetime'
import { handleTabListKeyDown } from '@/features/admin/useDialogKeyboard'
import type { Database } from '@/types/database'

type ConversationRow = Database['public']['Tables']['conversations']['Row']
type Conversation = ConversationRow & {
  last_message_body?: string | null
  last_message_sender?: string | null
}
type Message = Database['public']['Tables']['messages']['Row']
type MessageRef = Database['public']['Tables']['message_refs']['Row']

async function fetchConversations(): Promise<Conversation[]> {
  const { data, error } = await supabase
    .from('conversations')
    .select('*')
    .order('last_message_at', { ascending: false })
    .limit(100)
  if (error) throw new Error(error.message)
  const conversations = (data ?? []) as Conversation[]
  if (conversations.length === 0) return conversations

  // FR-33: danh sách cần tin cuối. Lấy một lượt tin gần đây của các hội thoại
  // đang có rồi giữ tin mới nhất cho từng hội thoại; lỗi phần xem trước không
  // làm hỏng cả danh sách.
  try {
    const ids = conversations.map((conversation) => conversation.id)
    const { data: recentMessages, error: messageError } = await supabase
      .from('messages')
      .select('conversation_id, body, sender, created_at, id')
      .in('conversation_id', ids)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(2000)
    if (messageError) return conversations
    const latest = new Map<number, { body: string; sender: string }>()
    for (const row of recentMessages ?? []) {
      const message = row as Pick<Message, 'conversation_id' | 'body' | 'sender'>
      if (!latest.has(message.conversation_id)) {
        latest.set(message.conversation_id, {
          body: message.body,
          sender: message.sender,
        })
      }
    }
    return conversations.map((conversation) => {
      const last = latest.get(conversation.id)
      return {
        ...conversation,
        last_message_body: last?.body ?? null,
        last_message_sender: last?.sender ?? null,
      }
    })
  } catch {
    return conversations
  }
}

async function fetchMessages(conversationId: number): Promise<Message[]> {
  // Lấy 200 tin MỚI NHẤT (giảm dần rồi đảo lại thành cũ → mới để hiển thị).
  const { data, error } = await supabase
    .from('messages')
    .select('*')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(200)
  if (error) throw new Error(error.message)
  return (data ?? []).slice().reverse()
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

function conversationLabel(conv: Conversation): string {
  const name = conv.customer_id ? `Khách #${conv.customer_id}` : 'Vãng lai'
  return conv.guest_token ? `${name} (tạm 24 giờ)` : name
}

/** A-10 — Chat (/admin/chat). Messenger-style: danh sách hội thoại + hội thoại đang chọn. */
export function A10Chat() {
  const [searchParams] = useSearchParams()
  /** A-09 mở thẳng một hội thoại bằng `/admin/chat?c=<id>`. */
  const requestedConversation = Number(searchParams.get('c')) || null
  /** A-03 "Nhắn khách": mở chat kèm tham chiếu đơn `/admin/chat?order=<id>`. */
  const requestedOrder = Number(searchParams.get('order')) || null
  const [state, setState] = useState<'loading' | 'error' | 'empty' | 'success'>('loading')
  const [error, setError] = useState<string | null>(null)
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [activeId, setActiveId] = useState<number | null>(null)
  const [view, setView] = useState<'list' | 'conversation'>(() =>
    requestedOrder ? 'conversation' : 'list',
  )
  const [pendingOrderRef, setPendingOrderRef] = useState<{ id: number; code: string } | null>(null)
  /** Đơn chưa có hội thoại: giữ liên hệ của khách để tạo hội thoại ở lần gửi đầu. */
  const [pendingContact, setPendingContact] = useState<OrderChatContact | null>(null)
  const [orderUnavailable, setOrderUnavailable] = useState<string | null>(null)
  const [messages, setMessages] = useState<Message[]>([])
  const [messageRefs, setMessageRefs] = useState<MessageRef[]>([])
  const [orderDetails, setOrderDetails] = useState<Record<number, OrderDetail | null>>({})
  const fetchedOrdersRef = useRef<Set<number>>(new Set())
  const [loadedFor, setLoadedFor] = useState<{ id: number; key: number } | null>(null)
  const [loadError, setLoadError] = useState<{ id: number; key: number; message: string } | null>(null)
  const [sendError, setSendError] = useState<{ id: number | null; message: string } | null>(null)
  const [body, setBody] = useState('')
  const [sending, setSending] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const messagesRef = useRef<HTMLDivElement>(null)
  const stickToBottomRef = useRef(true)
  // Bỏ qua scroll do chính layout đổi (ẩn/hiện navbar) hoặc auto-scroll gây ra.
  const suppressChromeUntilRef = useRef(0)
  // Hội thoại vừa mở/chuyển: luôn cuộn xuống tin mới nhất thay vì giữ vị trí cũ.
  const lastScrollContextRef = useRef('')

  // Tải danh sách hội thoại
  useEffect(() => {
    let cancelled = false
    fetchConversations()
      .then(async (data) => {
        if (cancelled) return
        setConversations(data)
        setState(data.length === 0 ? 'empty' : 'success')
        if (activeId === null) {
          let nextActive: number | null = null
          if (!requestedOrder && requestedConversation && data.length > 0) {
            nextActive = data.find((conv) => conv.id === requestedConversation)?.id ?? null
          }
          if (nextActive === null && !requestedOrder && !requestedConversation && data.length > 0) {
            nextActive = data[0]?.id ?? null
          }
          if (nextActive !== null) {
            setActiveId(nextActive)
            if (requestedConversation) setView('conversation')
          }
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

  // A-03/A-02 "Nhắn khách": mở chat kèm ngữ cảnh đơn. Tìm hội thoại của khách
  // (tài khoản hoặc khách vãng lai theo guest_token); chưa có thì soạn nháp,
  // hội thoại được tạo ở lần gửi đầu tiên.
  useEffect(() => {
    if (!requestedOrder) return
    let cancelled = false
    async function resolveOrderChat() {
      try {
        const order = await fetchOrder(requestedOrder!)
        if (cancelled) return
        const code = order?.code ?? String(requestedOrder)
        const contact = order ? orderChatContact(order) : null
        if (!contact) {
          setPendingOrderRef(null)
          setPendingContact(null)
          setOrderUnavailable(
            order
              ? `Đơn #${code} không có khách hàng hay thiết bị khách vãng lai để nhắn tin.`
              : `Không tìm thấy đơn #${requestedOrder}.`,
          )
          return
        }
        let conv: Conversation | null = null
        try {
          conv = await findOrderConversation(contact)
        } catch {
          conv = null
        }
        if (cancelled) return
        setOrderUnavailable(null)
        setPendingOrderRef({ id: requestedOrder!, code })
        if (conv) {
          setPendingContact(null)
          setConversations((prev) =>
            prev.some((item) => item.id === conv!.id) ? prev : [conv as Conversation, ...prev],
          )
          setActiveId(conv.id)
          setView('conversation')
        } else {
          setPendingContact(contact)
          setView('conversation')
        }
      } catch {
        if (cancelled) return
        setPendingOrderRef(null)
        setPendingContact(null)
        setOrderUnavailable(`Không tải được đơn #${requestedOrder} để mở chat.`)
      }
    }
    void resolveOrderChat()
    return () => {
      cancelled = true
    }
  }, [requestedOrder])

  // (Global channel đã chuyển sang AdminLayout để chạy trên mọi route.)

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

  // Tải chi tiết các đơn được tham chiếu trong tin nhắn, để hiện ngay trong chat.
  useEffect(() => {
    const ids = Array.from(
      new Set(messageRefs.map((r) => r.order_id).filter((id): id is number => id != null)),
    )
    const missing = ids.filter((id) => !fetchedOrdersRef.current.has(id))
    if (missing.length === 0) return
    for (const id of missing) {
      fetchedOrdersRef.current.add(id)
      fetchOrder(id)
        .then((order) => {
          setOrderDetails((prev) => ({ ...prev, [id]: order }))
        })
        .catch(() => {
          setOrderDetails((prev) => ({ ...prev, [id]: null }))
        })
    }
  }, [messageRefs])

  // Đồng bộ active conversation id cho AdminLayout (để không thông báo trùng).
  useEffect(() => {
    ;(window as unknown as { __adminActiveConvId?: number | null }).__adminActiveConvId = activeId
    return () => {
      ;(window as unknown as { __adminActiveConvId?: number | null }).__adminActiveConvId = null
    }
  }, [activeId])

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
          // Thông báo (in-app/sound hoặc OS push) do AdminLayout xử lý.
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

  // Cuộn xuống tin mới nhất khi mở/chuyển hội thoại hoặc có tin mới. Dùng
  // layout effect + cuộn thẳng container (không scrollIntoView mượt) để tin mới
  // nhất hiện ngay ở đáy trước khi paint, không chớp lên đầu danh sách.
  useLayoutEffect(() => {
    if (view !== 'conversation' || activeId === null) {
      lastScrollContextRef.current = ''
      return
    }
    const loaded = loadedFor?.id === activeId && loadedFor.key === reloadKey
    if (!loaded) return
    const el = messagesRef.current
    if (!el) return
    const contextKey = `${activeId}:${reloadKey}`
    if (lastScrollContextRef.current !== contextKey) {
      lastScrollContextRef.current = contextKey
      stickToBottomRef.current = true
    }
    if (!stickToBottomRef.current) return
    suppressChromeUntilRef.current = performance.now() + 400
    el.scrollTop = el.scrollHeight
  }, [messages, loadedFor, view, activeId, reloadKey])

  // Theo dõi vị trí cuộn để chỉ auto-scroll khi đang ở gần cuối.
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
  }, [view, activeId])

  // Mobile /admin/chat: ẩn bottom-nav khi cuộn xuống, hiện lại khi cuộn lên.
  // Header admin đã được CSS ẩn sẵn trên route chat mobile.
  useEffect(() => {
    if (view !== 'conversation' || activeId === null) return
    const el = messagesRef.current
    if (!el) return
    let lastY = el.scrollTop
    let hidden = false
    let ticking = false
    const emit = (next: boolean) => {
      if (next === hidden) return
      hidden = next
      // Navbar có transition 240ms làm đổi chiều cao khung chat; chốt cửa sổ
      // bỏ qua để scroll sinh ra từ layout không kích hoạt ẩn/hiện vòng lặp.
      suppressChromeUntilRef.current = performance.now() + 450
      window.dispatchEvent(new CustomEvent('admin-chat-nav', { detail: { hidden: next } }))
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
      window.dispatchEvent(new CustomEvent('admin-chat-nav', { detail: { hidden: false } }))
    }
  }, [view, activeId])

  async function send() {
    const text = body.trim()
    if (!text || sending) return
    if (activeId === null && !pendingContact) return
    const targetId = activeId
    setSendError(null)
    setSending(true)
    try {
      let convId = targetId
      let createdConv: Conversation | null = null
      if (convId === null) {
        if (!pendingContact) return
        createdConv = await ensureOrderConversation(pendingContact)
        convId = createdConv.id
      }
      await adminReply(convId, text, {
        orderId: pendingOrderRef?.id,
      })
      setBody('')
      setPendingOrderRef(null)
      setPendingContact(null)
      if (createdConv) {
        const newConv: Conversation = {
          ...createdConv,
          last_message_body: text,
          last_message_sender: 'staff',
        }
        setConversations((prev) =>
          prev.some((item) => item.id === newConv.id) ? prev : [newConv, ...prev],
        )
        setActiveId(newConv.id)
        setView('conversation')
      }
      // Realtime sẽ tự thêm tin mới; không cần reload
    } catch (err) {
      setSendError({ id: targetId, message: friendlyDataError(err) })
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
    (sendError && sendError.id === activeId ? sendError.message : null)

  function openConversation(id: number) {
    setActiveId(id)
    setView('conversation')
    setPendingOrderRef(null)
    setPendingContact(null)
    setOrderUnavailable(null)
    setSendError(null)
  }

  function renderComposer(placeholder: string) {
    const canSend = !sending && body.trim().length > 0 && (activeId !== null || pendingContact !== null)
    return (
      <div className="admin-chat-thread__composer">
        <textarea
          className="admin-input admin-textarea--short"
          value={body}
          onChange={(event) => setBody(event.target.value)}
          maxLength={1000}
          placeholder={placeholder}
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
          disabled={!canSend}
          onClick={() => void send()}
          aria-label={sending ? 'Đang gửi tin nhắn' : 'Gửi tin nhắn'}
          aria-busy={sending}
        >
          <Send aria-hidden="true" />
        </button>
      </div>
    )
  }

  return (
    <section className="admin-page" aria-labelledby="admin-page-title">
      <AdminPageHeader
        title={
          view === 'conversation' && activeConv ? (
            <span>{conversationLabel(activeConv)}</span>
          ) : view === 'conversation' && pendingOrderRef ? (
            <span>Đơn #{pendingOrderRef.code}</span>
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
                onClick={() => openConversation(conversation.id)}
              >
                <span className="admin-row__main">
                  <span className="admin-row__title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    {conversationLabel(conversation)}
                    {isUnread(conversation) ? (
                      <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#2563eb', display: 'inline-block' }} />
                    ) : null}
                  </span>
                  <span className="admin-row__meta admin-chat-list__preview">
                    {conversation.last_message_body
                      ? `${conversation.last_message_sender === 'staff' ? 'Quán: ' : ''}${conversation.last_message_body}`
                      : 'Chưa có tin nhắn'}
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
          {view === 'conversation' ? (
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

              {activeConv ? (
                <>
                  {/* Mobile: tên khách gọn thay cho header chung đã ẩn, nằm dưới dải chọn chat ngang. */}
                  <h2 className="admin-chat-customer">{conversationLabel(activeConv)}</h2>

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
                                            background: 'rgba(255,255,255,0.18)',
                                            border: '1px solid rgba(255,255,255,0.28)',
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
                                                      {it.quantity}× {it.product_name}
                                                      {it.variants?.length
                                                        ? ` (${it.variants.map((v) => `${v.group_name}: ${v.choice_name}`).join(', ')})`
                                                        : ''}
                                                      {' — '}
                                                      {Number(it.line_total ?? 0).toLocaleString('vi-VN')}đ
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
                                    return (
                                      <span key={ref.id} style={{ marginRight: '0.25rem' }}>
                                        {ref.product_id ? `Món #${ref.product_id}` : ''}
                                        {ref.note ? ` — ${ref.note}` : ''}
                                      </span>
                                    )
                                  })}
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

                  {pendingOrderRef ? (
                    <div className="admin-chat-order-ref">
                      Đang nhắn về đơn #{pendingOrderRef.code}
                    </div>
                  ) : null}

                  {/* Ô soạn tin: input và nút gửi cùng một hàng, nút là icon. */}
                  {renderComposer('Trả lời khách…')}
                </>
              ) : pendingContact && pendingOrderRef ? (
                <>
                  <h2 className="admin-chat-customer">Đơn #{pendingOrderRef.code}</h2>
                  <div className="admin-chat-thread__messages" ref={messagesRef}>
                    {messageError ? <p className="admin-error">{messageError}</p> : null}
                    <p className="admin-field__hint">
                      Chưa có hội thoại với khách của đơn #{pendingOrderRef.code}. Gửi tin nhắn đầu tiên để bắt đầu.
                    </p>
                  </div>
                  <div className="admin-chat-order-ref">
                    Đang nhắn về đơn #{pendingOrderRef.code}
                  </div>
                  {renderComposer(`Nhắn khách về đơn #${pendingOrderRef.code}…`)}
                </>
              ) : orderUnavailable ? (
                <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#6b7280', padding: '1rem', textAlign: 'center' }}>
                  {orderUnavailable}
                </div>
              ) : requestedOrder ? (
                <div className="admin-chat-thread__loading">
                  <ScreenState state="loading" loadingLabel="Đang mở chat cho đơn…" />
                </div>
              ) : (
                <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#6b7280' }}>
                  Chọn một hội thoại để xem tin nhắn
                </div>
              )}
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
