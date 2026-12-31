import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { NavLink } from 'react-router-dom'
import { Trash2, X } from 'lucide-react'
import { formatVnd } from '@/lib/money'
import { fetchPublicSettings } from '@/data/publicSettings'
import { lineTotal } from './cartModel'
import { useCart } from '@/features/cart'

function formatReceiptDate(): string {
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date())
}

/** Giờ dự kiến sẵn sàng = now + số phút server trả về. Chỉ để hiển thị;
 *  con số cuối cùng do server tính lại trong R-01. */
function estimateReadyTime(minutes: number): string {
  const at = new Date(Date.now() + minutes * 60_000)
  return new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(at)
}

/**
 * C-04 Receipt Panel — giỏ hàng dựng như tờ hóa đơn giấy.
 *
 * Mobile: trượt từ trên xuống bằng `transform`, nền mờ dừng phía trên bottom
 * navigation để thanh nav vẫn thấy và bấm được. Desktop: trượt từ phải.
 * Panel luôn được mount để đóng cũng có hiệu ứng; khi đóng thì `inert`.
 *
 * Chỉ dựng khung + số lượng + xoá + tổng. Ghi chú chung của đơn và validation
 * thuộc Phase 5.3.
 */
export function ReceiptPanel({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const {
    lines,
    totalAmount,
    setQuantity,
    removeLine,
    orderType,
    orderNote,
    setOrderNote,
    checks,
    checkError,
    revalidate,
  } = useCart()
  const isDelivery = orderType === 'delivery'
  const receiptRef = useRef<HTMLElement>(null)
  const orderNoteRef = useRef<HTMLTextAreaElement>(null)

  // Ghi chú đơn tự giãn theo nội dung, co lại khi xoá bớt; không mở rộng sẵn.
  useLayoutEffect(() => {
    const textarea = orderNoteRef.current
    if (!textarea) return
    textarea.style.height = 'auto'
    const next = textarea.scrollHeight > 0 ? Math.min(textarea.scrollHeight, 160) : 0
    textarea.style.height = next > 0 ? `${next}px` : ''
  }, [orderNote, open, lines.length])

  // Mở lại giỏ là kiểm lại với server (spec C-04: R-27).
  useEffect(() => {
    if (!open) return
    void revalidate()
  }, [open, revalidate])

  /** Có dòng không đặt được: hết bán hoặc giá đã đổi mà khách chưa xác nhận. */
  const hasBlockingIssue = lines.some((line) => {
    const check = checks[line.key]
    return check ? !check.available || check.changed : false
  })

  // Số phút chờ lấy từ `v_public_settings.wait_default_min` (server), không hard-code.
  const [waitMinutes, setWaitMinutes] = useState<number | null>(null)
  useEffect(() => {
    let cancelled = false
    fetchPublicSettings()
      .then((settings) => {
        if (!cancelled) setWaitMinutes(settings.waitDefaultMin)
      })
      .catch(() => {
        // Không đọc được cấu hình thì ẩn dòng dự kiến, không bịa số.
        if (!cancelled) setWaitMinutes(null)
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!open) return
    const dialog = receiptRef.current
    if (!dialog) return
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const focusableSelector =
      'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
    const focusable = () => Array.from(dialog.querySelectorAll<HTMLElement>(focusableSelector))
    const firstFrame = requestAnimationFrame(() => dialog.querySelector<HTMLElement>('.receipt__close')?.focus())
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose()
        return
      }
      if (event.key !== 'Tab') return
      const elements = focusable()
      if (elements.length === 0) {
        event.preventDefault()
        return
      }
      const first = elements[0]
      const last = elements[elements.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last?.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first?.focus()
      } else if (!dialog.contains(document.activeElement)) {
        event.preventDefault()
        first?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      cancelAnimationFrame(firstFrame)
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = previousOverflow
      if (previousFocus?.isConnected) previousFocus.focus()
    }
  }, [open, onClose])

  return (
    <div
      className={open ? 'receipt-layer is-open' : 'receipt-layer'}
      aria-hidden={!open}
      inert={!open}
    >
      <div className="receipt-overlay" role="presentation" onClick={onClose} />

      <aside ref={receiptRef} className="receipt" role="dialog" aria-modal="true" aria-label="Hóa đơn">
        <div className="receipt__paper">
          <div className="receipt__scroll">
            <header className="receipt__head">
              <h2 className="receipt__shop">NHƯ NGỌC HỒ</h2>
              <p className="receipt__title">HÓA ĐƠN TẠM TÍNH</p>
              <p className="receipt__date">{formatReceiptDate()}</p>
              <button
                type="button"
                className="receipt__close"
                onClick={onClose}
                aria-label="Đóng hóa đơn"
              >
                <X aria-hidden="true" />
              </button>
            </header>

            <div className="receipt__rule" />

            {lines.length === 0 ? (
              <p className="receipt__empty">Chưa có món nào trong giỏ hàng.</p>
            ) : (
              <>
                {/* Ba cột dùng chung một khai báo grid để thẳng hàng với từng dòng. */}
                <div className="receipt__cols" aria-hidden="true">
                  <span>MÓN</span>
                  <span className="receipt__cols-qty">SL</span>
                  <span className="receipt__cols-amt">TIỀN</span>
                  <span />
                </div>
                <div className="receipt__items">
                  {lines.map((line) => {
                    const check = checks[line.key]
                    return (
                    <article className="receipt__item" key={line.key}>
                      {/* Một hàng ngang: tên món · số lượng · giá · xoá. */}
                      <div className="receipt__item-row">
                        <span className="receipt__name">{line.name}</span>

                        <span className="receipt__stepper">
                          <button
                            type="button"
                            className="receipt__step"
                            onClick={() => setQuantity(line.key, line.quantity - 1)}
                            aria-label={`Bớt ${line.name}`}
                          >
                            −
                          </button>
                          <span className="receipt__step-value">{line.quantity}</span>
                          <button
                            type="button"
                            className="receipt__step"
                            onClick={() => setQuantity(line.key, line.quantity + 1)}
                            aria-label={`Thêm ${line.name}`}
                          >
                            +
                          </button>
                        </span>

                        <span className="receipt__amt">
                          {formatVnd(lineTotal(line))}
                        </span>

                        <button
                          type="button"
                          className="receipt__remove"
                          onClick={() => removeLine(line.key)}
                          aria-label={`Xoá ${line.name}`}
                        >
                          <Trash2 aria-hidden="true" />
                        </button>
                      </div>

                      {/* Phần dưới món dành cho lựa chọn và ghi chú. */}
                      {line.choices.length > 0 || line.note ? (
                        <p className="receipt__item-meta">
                          {line.choices
                            .map((choice) => {
                              const quantity = choice.quantity && choice.quantity > 1
                                ? ` ×${choice.quantity}`
                                : ''
                              const price = choice.priceDelta > 0
                                ? ` +${formatVnd(choice.priceDelta)}`
                                : ''
                              return `${choice.name}${quantity}${price}`
                            })
                            .join(' · ')}
                          {line.choices.length > 0 && line.note ? ' · ' : ''}
                          {line.note}
                        </p>
                      ) : null}

                      {/* R-27: món hết hoặc giá đã đổi — vẫn hiện để khách sửa/xoá. */}
                      {check && !check.available ? (
                        <p className="receipt__item-flag">Món này đã hết. Bỏ ra khỏi giỏ để đặt.</p>
                      ) : null}
                      {check && check.available && check.changed ? (
                        <p className="receipt__item-flag">
                          Giá đã đổi thành{' '}
                          {check.price !== null ? formatVnd(check.price) : 'giá mới'}. Bỏ và thêm
                          lại món để dùng giá mới.
                        </p>
                      ) : null}
                    </article>
                    )
                  })}
                </div>

                {/* Ghi chú chung của đơn (spec C-04) — khác ghi chú từng món. */}
                <label className="receipt__order-note">
                  <span>Ghi chú cho đơn</span>
                  <textarea
                    ref={orderNoteRef}
                    maxLength={200}
                    rows={1}
                    value={orderNote}
                    onChange={(event) => setOrderNote(event.target.value)}
                  />
                </label>

                {/* Phí ship: quán báo sau, không hiện số (spec C-04). */}
                {isDelivery ? (
                  <div className="receipt__sum">
                    <span>PHÍ SHIP</span>
                    <span>Quán sẽ báo</span>
                  </div>
                ) : null}

                <div className="receipt__sum">
                  <span>DỰ KIẾN SẴN SÀNG</span>
                  <span>
                    {waitMinutes === null
                      ? '—'
                      : estimateReadyTime(isDelivery ? waitMinutes + 20 : waitMinutes)}
                  </span>
                </div>

                {isDelivery ? (
                  <p className="receipt__note-line">Thời gian giao do quán báo khi nhận đơn.</p>
                ) : null}
              </>
            )}

            <p className="receipt__thanks">CẢM ƠN QUÝ KHÁCH!</p>
          </div>

          {/* Footer cố định (ngoài vùng cuộn): tạm tính, ghi chú giá tham khảo, CTA. */}
          <footer className="receipt__footer">
              <div className="receipt__sum receipt__sum--total">
                <span>TẠM TÍNH</span>
                <span className="receipt__sum-value">{formatVnd(totalAmount)}</span>
              </div>
              <p className="receipt__footnote">Giá chỉ tham khảo · Thanh toán khi nhận</p>
              {checkError ? (
                <p className="receipt__item-flag">
                  {checkError}{' '}
                  <button type="button" className="receipt__retry" onClick={() => void revalidate()}>
                    Thử lại
                  </button>
                </p>
              ) : null}
              {hasBlockingIssue ? (
                <p className="receipt__item-flag">
                  Có món cần xử lý ở trên trước khi đặt hàng.
                </p>
              ) : null}
              {lines.length === 0 ? (
                <button
                  type="button"
                  className="button button--primary button--block receipt__cta"
                  disabled
                >
                  Đặt hàng
                </button>
              ) : (
                <NavLink
                  to="/checkout"
                  className={`button button--primary button--block receipt__cta${hasBlockingIssue ? ' is-disabled' : ''}`}
                  aria-disabled={hasBlockingIssue}
                  onClick={(event) => {
                    if (hasBlockingIssue) {
                      event.preventDefault()
                      return
                    }
                    onClose()
                  }}
                >
                  Đặt hàng
                </NavLink>
              )}
          </footer>
        </div>

        {/* Mép răng cưa: `border-image ... round` tự khớp trọn số răng vào bề
         * ngang tờ nên không có nửa răng lẻ ở hai góc. */}
        <span className="receipt__tear" aria-hidden="true" />
      </aside>
    </div>
  )
}
