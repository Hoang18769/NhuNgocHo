import { useEffect, useState } from 'react'
import { friendlyDataError } from '@/lib/errors'
import { ScreenState } from '@/components/ScreenState'
import { AdminPageHeader } from '@/components/admin/AdminPageHeader'
import { supabase } from '@/lib/supabase'
import { formatDateTime } from '@/lib/datetime'
import type { Database } from '@/types/database'

type Conversation = Database['public']['Tables']['conversations']['Row']
type Message = Database['public']['Tables']['messages']['Row']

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

/** A-10 — Chat (/admin/chat). Trả lời qua R-23 (admin_reply). */
export function A10Chat() {
  const [state, setState] = useState<'loading' | 'error' | 'empty' | 'success'>('loading')
  const [error, setError] = useState<string | null>(null)
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [activeId, setActiveId] = useState<number | null>(null)
  const [messages, setMessages] = useState<Message[]>([])
  const [messageError, setMessageError] = useState<string | null>(null)
  const [body, setBody] = useState('')
  const [isGoodExample, setIsGoodExample] = useState(false)
  const [sending, setSending] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)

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
    return () => {
      cancelled = true
    }
    // activeId cố ý không phụ thuộc: chỉ chọn hội thoại đầu khi danh sách đổi.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadKey])

  useEffect(() => {
    if (activeId === null) return
    let cancelled = false
    fetchMessages(activeId)
      .then((data) => {
        if (!cancelled) setMessages(data)
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setMessageError(friendlyDataError(err))
        }
      })
    return () => {
      cancelled = true
    }
  }, [activeId, reloadKey])

  async function send() {
    if (!body.trim() || activeId === null) return
    setMessageError(null)
    setSending(true)
    try {
      // R-23 admin_reply chưa có trong DB (workbook mục 5, việc 8).
      // Trong lúc chờ, ghi thẳng bảng messages qua RLS admin_all.
      const { error: insertError } = await supabase.from('messages').insert({
        conversation_id: activeId,
        sender: 'staff',
        body: body.trim(),
        is_good_example: isGoodExample,
      })
      if (insertError) throw new Error(insertError.message)
      const { error: touchError } = await supabase
        .from('conversations')
        .update({ last_message_at: new Date().toISOString() })
        .eq('id', activeId)
      if (touchError) throw new Error(touchError.message)
      setBody('')
      setIsGoodExample(false)
      setReloadKey((key) => key + 1)
    } catch (err) {
      setMessageError(friendlyDataError(err))
    } finally {
      setSending(false)
    }
  }

  return (
    <section className="admin-page" aria-labelledby="admin-page-title">
      <AdminPageHeader />

      <div className="admin-panel">
        <ScreenState
          state={state}
          errorMessage={error ?? 'Không tải được hội thoại.'}
          onRetry={() => setReloadKey((key) => key + 1)}
          emptyTitle="Chưa có hội thoại"
          emptyDescription="Tin nhắn của khách sẽ hiện ở đây."
        >
          <div className="admin-form-grid">
            <div className="admin-list">
              {conversations.map((conversation) => (
                <button
                  key={conversation.id}
                  type="button"
                  className={
                    conversation.id === activeId ? 'admin-row admin-tab active' : 'admin-row admin-tab'
                  }
                  onClick={() => setActiveId(conversation.id)}
                  style={{ justifyContent: 'flex-start', textAlign: 'left' }}
                >
                  <span className="admin-row__main">
                    <span className="admin-row__title">
                      {conversation.customer_id ? `Khách #${conversation.customer_id}` : 'Vãng lai'}
                      {conversation.guest_token ? ' (tạm 24 giờ)' : ''}
                    </span>
                    <span className="admin-row__meta">
                      {formatDateTime(conversation.last_message_at)}
                    </span>
                  </span>
                </button>
              ))}
            </div>

            <div className="admin-panel">
              <p className="admin-subheading">Tin nhắn</p>
              {messageError ? <p className="admin-error">{messageError}</p> : null}
              <div className="admin-list" style={{ maxHeight: '360px', overflowY: 'auto' }}>
                {messages.length === 0 ? (
                  <p className="admin-field__hint">Chưa có tin nhắn.</p>
                ) : (
                  messages.map((message) => (
                    <div className="admin-row" key={message.id}>
                      <div className="admin-row__main">
                        <span className="admin-row__meta">
                          {message.sender === 'staff' ? 'Quán' : 'Khách'} ·{' '}
                          {formatDateTime(message.created_at)}
                          {message.is_good_example ? ' ★' : ''}
                        </span>
                        <span className="admin-row__title" style={{ fontWeight: 400 }}>
                          {message.body}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <textarea
                className="admin-input admin-textarea--short"
                value={body}
                onChange={(event) => setBody(event.target.value)}
                maxLength={1000}
                placeholder="Trả lời khách…"
                aria-label="Nội dung trả lời"
              />
              <label className="admin-checkbox">
                <input
                  type="checkbox"
                  checked={isGoodExample}
                  onChange={(event) => setIsGoodExample(event.target.checked)}
                />
                Đánh dấu là câu trả lời mẫu
              </label>
              <button
                type="button"
                className="button button--primary"
                disabled={sending || !body.trim()}
                onClick={() => void send()}
              >
                {sending ? 'Đang gửi…' : 'Gửi'}
              </button>
            </div>
          </div>
        </ScreenState>
      </div>
    </section>
  )
}
