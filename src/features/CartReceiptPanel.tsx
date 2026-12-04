import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Minus, Plus, Trash2, X } from 'lucide-react'
import { fetchMenuData } from '@/data/menu'
import { cartUnitPrice, useCart } from '@/data/cart'
import { formatVnd } from '@/lib/money'

export function CartReceiptPanel() {
  const { items, subtotal, receiptOpen, setReceiptOpen, setQuantity, removeItem, updateProduct, confirmPrice } = useCart()
  const [validating, setValidating] = useState(false)
  const [validationError, setValidationError] = useState('')
  const [validated, setValidated] = useState(false)

  useEffect(() => {
    if (!receiptOpen) return
    let active = true
    setValidating(true)
    setValidationError('')
    setValidated(false)
    fetchMenuData().then((data) => {
      if (!active) return
      const products = new Map(data.products.map((product) => [product.id, product]))
      items.forEach((line) => {
        const current = products.get(line.product.id)
        if (current) updateProduct(line.id, current)
        else updateProduct(line.id, { ...line.product, is_active: false, is_available: false })
      })
      setValidated(true)
    }).catch(() => {
      if (active) setValidationError('Chưa thể kiểm tra tình trạng món và giá. Giỏ hàng vẫn được giữ nguyên.')
    }).finally(() => {
      if (active) setValidating(false)
    })
    return () => { active = false }
  }, [receiptOpen])

  if (!receiptOpen) return null
  const hasUnavailable = items.some((line) => line.available === false)
  const hasUnconfirmedPrice = items.some((line) => line.previousUnitPrice !== null && !line.priceConfirmed)
  const canCheckout = items.length > 0 && validated && !validating && !hasUnavailable && !hasUnconfirmedPrice

  return (
    <div className="receipt-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setReceiptOpen(false) }}>
      <aside className="receipt-panel" role="dialog" aria-modal="true" aria-labelledby="receipt-title">
        <header className="receipt-panel__header">
          <div><p className="receipt-panel__brand">Như Ngọc Hồ</p><h2 id="receipt-title">Hóa đơn tạm tính</h2></div>
          <button type="button" className="customer-icon-link" aria-label="Đóng hóa đơn" onClick={() => setReceiptOpen(false)}><X aria-hidden="true" /></button>
        </header>

        {validating && <p className="receipt-panel__notice" role="status">Đang kiểm tra menu và giá hiện tại…</p>}
        {validationError && <div className="receipt-panel__error" role="alert"><p>{validationError}</p><button type="button" className="button button--secondary" onClick={() => setReceiptOpen(false)}>Đóng và thử lại sau</button></div>}

        <div className="receipt-panel__items">
          {items.length === 0 ? <div className="receipt-panel__empty"><strong>Chưa có món nào trong giỏ hàng</strong><span>Chọn món từ thực đơn để bắt đầu.</span></div> : items.map((line) => (
            <article className="receipt-line" key={line.id}>
              <div className="receipt-line__top">
                <div><strong>{line.product.name}</strong><small>{line.choices.map((choice) => choice.name).join(' · ') || line.product.unit}</small>
                  {line.toppings.map(({ product, quantity }) => <small key={product.id}>+ {product.name} × {quantity}</small>)}
                  {line.note && <small>Ghi chú: {line.note}</small>}
                </div>
                <strong>{formatVnd(cartUnitPrice(line) * line.quantity)}</strong>
              </div>
              {line.available === false && <p className="receipt-line__warning">Món hiện không thể đặt. Hãy bỏ món khỏi giỏ.</p>}
              {line.previousUnitPrice !== null && <div className="receipt-line__price-change" role="alert"><span>Giá mới {formatVnd(cartUnitPrice(line))} / món (trước {formatVnd(line.previousUnitPrice)})</span><button type="button" className="button button--secondary" onClick={() => confirmPrice(line.id)}>Đồng ý giá mới</button></div>}
              <div className="receipt-line__actions">
                <div className="receipt-quantity" aria-label={`Số lượng ${line.product.name}`}>
                  <button type="button" aria-label={`Giảm ${line.product.name}`} disabled={line.quantity <= 1} onClick={() => setQuantity(line.id, line.quantity - 1)}><Minus aria-hidden="true" /></button>
                  <output aria-live="polite">{line.quantity}</output>
                  <button type="button" aria-label={`Tăng ${line.product.name}`} disabled={line.quantity >= 99} onClick={() => setQuantity(line.id, line.quantity + 1)}><Plus aria-hidden="true" /></button>
                </div>
                <button type="button" className="receipt-remove" onClick={() => removeItem(line.id)}><Trash2 aria-hidden="true" /> Bỏ món</button>
              </div>
            </article>
          ))}
        </div>

        <footer className="receipt-panel__footer">
          <div className="receipt-panel__total"><span>Tạm tính</span><strong>{formatVnd(subtotal)}</strong></div>
          <p>Phí giao hàng: Quán sẽ báo (nếu chọn giao đi)</p>
          <Link className={`button button--primary button--block${canCheckout ? '' : ' is-disabled'}`} aria-disabled={!canCheckout} onClick={(event) => { if (!canCheckout) event.preventDefault(); else setReceiptOpen(false) }} to="/checkout">Tiếp tục thanh toán</Link>
          {!canCheckout && items.length > 0 && !validating && !validationError && <small>{hasUnavailable ? 'Xóa món không còn bán để tiếp tục.' : hasUnconfirmedPrice ? 'Xác nhận giá mới để tiếp tục.' : 'Cần kiểm tra menu trước khi tiếp tục.'}</small>}
          {!validated && !validating && validationError && <button type="button" className="button button--secondary button--block" onClick={() => { setReceiptOpen(false); setTimeout(() => setReceiptOpen(true), 0) }}>Thử kiểm tra lại</button>}
        </footer>
      </aside>
    </div>
  )
}
