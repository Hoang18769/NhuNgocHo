import { useState, type FormEvent } from 'react'
import { CheckCircle2, MessageSquareText, Star } from 'lucide-react'
import { CustomerPage, CustomerPanel, PrototypeNotice } from './CustomerScreenUI'

export function C14Feedback() {
  const [rating, setRating] = useState(0)
  const [message, setMessage] = useState('')
  const [contact, setContact] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [attempted, setAttempted] = useState(false)
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setAttempted(true)
    if (!message.trim()) return
    setSubmitted(true)
  }
  return (
    <CustomerPage title="Góp ý cho quán" description="Chia sẻ trải nghiệm của bạn để Như Ngọc Hồ phục vụ tốt hơn.">
      <PrototypeNotice>Góp ý không được gửi hoặc lưu. Đây là bản xem trước giao diện, chưa kết nối dịch vụ tiếp nhận.</PrototypeNotice>
      <div className="customer-feedback-layout">
        <CustomerPanel title={submitted ? 'Cảm ơn bạn đã chia sẻ' : 'Bạn thấy trải nghiệm hôm nay thế nào?'} description={submitted ? 'Nội dung vẫn chỉ nằm trong trang xem trước này.' : 'Mỗi góp ý đều giúp quán hoàn thiện hơn.'}>
          {submitted ? <div className="customer-feedback-success" role="status"><CheckCircle2 aria-hidden="true" /><strong>Bản xem trước đã ghi nhận nội dung trên màn hình.</strong><p>Chưa có dữ liệu nào được gửi đi.</p><button type="button" className="button button--secondary" onClick={() => { setSubmitted(false); setMessage(''); setRating(0) }}>Viết góp ý khác</button></div> : <form className="customer-form" onSubmit={submit} noValidate>
            <fieldset className="customer-rating-field"><legend>Đánh giá (không bắt buộc)</legend><div className="customer-rating" role="group" aria-label="Chọn số sao">
              {[1, 2, 3, 4, 5].map((value) => <button type="button" key={value} className={rating >= value ? 'is-selected' : ''} aria-label={`${value} sao`} aria-pressed={rating === value} onClick={() => setRating(value)}><Star aria-hidden="true" fill={rating >= value ? 'currentColor' : 'none'} /></button>)}
              <span>{rating ? `${rating}/5` : 'Chọn số sao'}</span>
            </div></fieldset>
            <label className="customer-field"><span>Nội dung góp ý</span><textarea rows={6} maxLength={2000} value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Điều gì khiến bạn hài lòng hoặc muốn quán cải thiện?" aria-invalid={attempted && !message.trim()} required /><small className="customer-field__hint">{message.length}/2000 ký tự</small>{attempted && !message.trim() ? <small role="alert">Vui lòng nhập nội dung góp ý.</small> : null}</label>
            <label className="customer-field"><span>Số điện thoại hoặc email <small>(không bắt buộc)</small></span><input value={contact} onChange={(event) => setContact(event.target.value)} placeholder="Nếu bạn muốn quán phản hồi" /></label>
            <button type="submit" className="button button--primary button--block"><MessageSquareText aria-hidden="true" /> Gửi góp ý</button>
          </form>}
        </CustomerPanel>
        <aside className="customer-feedback-aside"><span className="customer-feedback-aside__icon"><MessageSquareText aria-hidden="true" /></span><h2>Lời góp ý chân thành luôn được trân trọng.</h2><p>Hãy cho quán biết món ăn, cách phục vụ hoặc trải nghiệm giao nhận khiến bạn nhớ nhất.</p></aside>
      </div>
    </CustomerPage>
  )
}
