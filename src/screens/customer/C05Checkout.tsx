import { Placeholder } from '@/components/Placeholder'

/** C-05 — Thanh toán (/checkout). */
export function C05Checkout() {
  return (
    <Placeholder
      code="C-05"
      title="Thanh toán"
      summary="Ba nhánh: pickup_now (tên, ghi chú, thanh toán), pickup_scheduled (get_slots), delivery (sổ địa chỉ + khoảng cách)."
      todos={[
        'Chống bấm đúp bằng idempotency_key; lỗi R-01 hiển thị câu dễ hiểu.',
        'PRICE_CHANGED: hiện giá mới để khách đồng ý lại.',
        'pickup_now: MoMo QR tĩnh + "Tôi đã chuyển" + Copy lời nhắn sẵn (Q-07).',
        'delivery: chỉ tiền mặt khi nhận hàng, ẩn MoMo (Q-08).',
        'Quá delivery_max_km: chặn và giải thích; đơn rơi vào request thì đổi nút thành "Gửi yêu cầu cho quán".',
      ]}
    />
  )
}
