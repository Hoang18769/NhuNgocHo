import { useState, type FormEvent } from 'react'
import { ArrowLeft, MessageSquareText, Send, Store } from 'lucide-react'
import { Link } from 'react-router-dom'
import { CustomerPage, PrototypeNotice } from './CustomerScreenUI'

type Message = { id: number; from: 'shop' | 'guest'; text: string; time: string }
const initialMessages: Message[] = [
  { id: 1, from: 'shop', text: 'Như Ngọc Hồ xin chào! Bạn cần quán hỗ trợ điều gì ạ?', time: '11:18' },
  { id: 2, from: 'guest', text: 'Cho mình hỏi món cơm gà có thể để riêng sốt không ạ?', time: '11:20' },
  { id: 3, from: 'shop', text: 'Được ạ. Bạn ghi chú thêm khi đặt món để bếp chuẩn bị nhé.', time: '11:21' },
]

export function C12Chat() {
  const [messages, setMessages] = useState(initialMessages)
  const [draft, setDraft] = useState('')
  const [notice, setNotice] = useState('')
  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const text = draft.trim()
    if (!text) return
    setMessages((items) => [...items, { id: Date.now(), from: 'guest', text, time: new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit' }).format(new Date()) }])
    setDraft('')
    setNotice('Tin nhắn chỉ hiển thị trong phiên xem trước; chưa được gửi đến quán.')
  }

  return (
    <CustomerPage title="Trò chuyện với quán" description="Nhắn cho Như Ngọc Hồ nếu bạn cần hỗ trợ về món ăn hoặc đơn hàng." eyebrow="Hỗ trợ khách hàng">
      <PrototypeNotice>Tin nhắn minh họa · nội dung mới chỉ lưu trong bộ nhớ của trang và sẽ mất khi tải lại.</PrototypeNotice>
      <section className="customer-chat" aria-label="Cuộc trò chuyện với quán">
        <header className="customer-chat__header"><Link to="/orders" className="customer-chat__back" aria-label="Quay lại đơn hàng"><ArrowLeft aria-hidden="true" /></Link><span className="customer-chat__avatar"><Store aria-hidden="true" /></span><div><strong>Như Ngọc Hồ</strong><span><i aria-hidden="true" /> Thường phản hồi trong vài phút</span></div><span className="customer-chat__order-ref">Đơn 2811-012</span></header>
        <div className="customer-chat__context"><MessageSquareText aria-hidden="true" /><span>Đang trao đổi về <strong>Đơn 2811-012</strong> · Đang chuẩn bị</span><Link to="/orders/2811-012">Xem đơn</Link></div>
        <div className="customer-chat__messages" aria-live="polite">
          <p className="customer-chat__day">Hôm nay</p>
          {messages.map((message) => <article className={`customer-message customer-message--${message.from}`} key={message.id}>
            {message.from === 'shop' ? <span className="customer-message__sender">Quán</span> : null}
            <p>{message.text}</p><time>{message.time}</time>
          </article>)}
        </div>
        {notice ? <p className="customer-chat__notice" role="status">{notice}</p> : null}
        <form className="customer-chat__composer" onSubmit={send}>
          <label className="sr-only" htmlFor="customer-chat-message">Tin nhắn của bạn</label>
          <textarea id="customer-chat-message" rows={1} maxLength={1000} value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Viết tin nhắn…" />
          <span className="customer-chat__counter">{draft.length}/1000</span>
          <button type="submit" className="customer-chat__send" aria-label="Gửi tin nhắn" disabled={!draft.trim()}><Send aria-hidden="true" /></button>
        </form>
      </section>
    </CustomerPage>
  )
}
