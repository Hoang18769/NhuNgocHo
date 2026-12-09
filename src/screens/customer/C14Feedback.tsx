import { useState, type FormEvent } from 'react'
import { CheckCircle2, MessageSquareText, Star } from 'lucide-react'
import { CustomerPage, CustomerPanel } from './CustomerScreenUI'
import { sendFeedback } from '@/data/customerActivity'
import { friendlyDataError } from '@/lib/errors'
import { notifyError } from '@/lib/notify'

/**
 * C-14 — Góp ý (FR-20, BR-59).
 *
 * Ghi vào bảng `feedback` với `status = 'new'` để A-11 xử lý. Khách vãng lai
 * được gửi nhưng không có lịch sử góp ý (BR-59).
 */
export function C14Feedback() {
  const [rating, setRating] = useState(0)
  const [message, setMessage] = useState('')
  const [contact, setContact] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [attempted, setAttempted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setAttempted(true)
    setError(null)
    if (!message.trim()) return

    setBusy(true)
    try {
      await sendFeedback({
        rating: rating > 0 ? rating : null,
        message,
        contact: contact.trim() || null,
      })
      setSubmitted(true)
    } catch (err) {
      { const msg = friendlyDataError(err); setError(msg); notifyError(msg) }
    } finally {
      setBusy(false)
    }
  }

  return (
    <CustomerPage title="Góp ý cho quán" description="Chia sẻ trải nghiệm của bạn để Như Ngọc Hồ phục vụ tốt hơn.">
      {error ? <p className="customer-form-message" role="alert">{error}</p> : null}

      <div className="customer-feedback-layout">
        <CustomerPanel
          title={submitted ? 'Cảm ơn bạn đã chia sẻ' : 'Bạn thấy trải nghiệm hôm nay thế nào?'}
          description={submitted ? 'Quán đã nhận được góp ý của bạn.' : 'Mỗi góp ý đều giúp quán hoàn thiện hơn.'}
        >
          {submitted ? (
            <div className="customer-feedback-success" role="status">
              <CheckCircle2 aria-hidden="true" />
              <strong>Quán đã nhận được góp ý</strong>
              <p>Cảm ơn bạn. Quán sẽ đọc và phản hồi nếu bạn để lại thông tin liên hệ.</p>
              <button
                type="button"
                className="button button--secondary"
                onClick={() => {
                  setSubmitted(false)
                  setMessage('')
                  setRating(0)
                  setContact('')
                  setAttempted(false)
                }}
              >
                Viết góp ý khác
              </button>
            </div>
          ) : (
            <form className="customer-form" onSubmit={submit} noValidate>
              <fieldset className="customer-rating-field">
                <legend>Đánh giá (không bắt buộc)</legend>
                <div className="customer-rating" role="group" aria-label="Chọn số sao">
                  {[1, 2, 3, 4, 5].map((value) => (
                    <button
                      type="button"
                      key={value}
                      className={rating >= value ? 'is-selected' : ''}
                      aria-label={`${value} sao`}
                      aria-pressed={rating === value}
                      onClick={() => setRating(value)}
                    >
                      <Star aria-hidden="true" fill={rating >= value ? 'currentColor' : 'none'} />
                    </button>
                  ))}
                  <span>{rating ? `${rating}/5` : 'Chọn số sao'}</span>
                </div>
              </fieldset>
              <label className="customer-field">
                <span>Nội dung góp ý</span>
                <textarea
                  rows={6}
                  maxLength={2000}
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                  placeholder="Điều gì khiến bạn hài lòng hoặc muốn quán cải thiện?"
                  aria-invalid={attempted && !message.trim()}
                  required
                />
                <small className="customer-field__hint">{message.length}/2000 ký tự</small>
                {attempted && !message.trim() ? <small role="alert">Vui lòng nhập nội dung góp ý.</small> : null}
              </label>
              <label className="customer-field">
                <span>Số điện thoại hoặc email <small>(không bắt buộc)</small></span>
                <input
                  value={contact}
                  onChange={(event) => setContact(event.target.value)}
                  placeholder="Nếu bạn muốn quán phản hồi"
                />
              </label>
              <button type="submit" className="button button--primary button--block" disabled={busy}>
                <MessageSquareText aria-hidden="true" /> {busy ? 'Đang gửi…' : 'Gửi góp ý'}
              </button>
            </form>
          )}
        </CustomerPanel>

        <aside className="customer-feedback-aside">
          <span className="customer-feedback-aside__icon"><MessageSquareText aria-hidden="true" /></span>
          <h2>Lời góp ý chân thành luôn được trân trọng.</h2>
          <p>Hãy cho quán biết món ăn, cách phục vụ hoặc trải nghiệm giao nhận khiến bạn nhớ nhất.</p>
        </aside>
      </div>
    </CustomerPage>
  )
}
