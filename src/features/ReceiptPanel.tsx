import { useEffect, useState } from 'react'
import { NavLink } from 'react-router-dom'
import { Trash2, X } from 'lucide-react'
import { formatVnd } from '@/lib/money'
import { fetchPublicSettings } from '@/data/publicSettings'
import { lineUnitPrice } from './cartModel'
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
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  return (
    <div
      className={open ? 'receipt-layer is-open' : 'receipt-layer'}
      aria-hidden={!open}
      inert={!open}
    >
      <div className="receipt-overlay" role="presentation" onClick={onClose} />

      <aside className="receipt" role="dialog" aria-modal="true" aria-label="Hóa đơn">
        <div className="receipt__paper">
          <div className="receipt__scroll">
            {/* Tiêu đề gọn một hàng: tên quán + ngày. */}
            <header className="receipt__head">
              <h2 className="receipt__shop">NHƯ NGỌC HỒ</h2>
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
              <p className="receipt__empty">
                Giỏ đang trống.
                <br />
                Chọn món trong Menu nhé.
              </p>
            ) : (
              <>
                {/* Ba cột dùng chung một khai báo grid để thẳng hàng với từng dòng. */}
                <div className="receipt__cols" aria-hidden="true">
                  <span>MÓN</span>
                  <span className="receipt__cols-qty">SL</span>
                  <span className="receipt__cols-amt">TIỀN</span>
                  <span />
                </div>
                <div className="receipt__rule receipt__rule--dashed" />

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
                          {formatVnd(lineUnitPrice(line) * line.quantity)}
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
                            .map((choice) =>
                              choice.quantity && choice.quantity > 1
                                ? `${choice.name} ×${choice.quantity}`
                                : choice.name,
                            )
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

                <div className="receipt__rule receipt__rule--dashed" />

                {/* Ghi chú chung của đơn (spec C-04) — khác ghi chú từng món. */}
                <label className="receipt__order-note">
                  <span>Ghi chú cho đơn</span>
                  <textarea
                    maxLength={200}
                    rows={2}
                    placeholder="Ví dụ: giao trước 12h, gọi trước khi tới…"
                    value={orderNote}
                    onChange={(event) => setOrderNote(event.target.value)}
                  />
                </label>

                <div className="receipt__rule receipt__rule--dashed" />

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
            <div className="receipt__barcode" aria-hidden="true" />
          </div>

          {/* Footer cố định (ngoài vùng cuộn): tạm tính, ghi chú giá tham khảo, CTA. */}
          {lines.length > 0 ? (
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
              <NavLink
                to="/checkout"
                className="button button--primary button--block receipt__cta"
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
            </footer>
          ) : null}
        </div>

        {/* Mép răng cưa: `border-image ... round` tự khớp trọn số răng vào bề
         * ngang tờ nên không có nửa răng lẻ ở hai góc. */}
        <span className="receipt__tear" aria-hidden="true" />
      </aside>
    </div>
  )
}
