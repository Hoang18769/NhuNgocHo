import { Placeholder } from '@/components/Placeholder'

/** C-07 — Theo dõi đơn (/orders/:id hoặc /o/:public_id). */
export function C07OrderTracking() {
  return (
    <Placeholder
      code="C-07"
      title="Theo dõi đơn"
      summary="Mã đơn, nhãn trạng thái, giờ dự kiến kèm lịch sử cộng thêm, danh sách món và tổng, Xin huỷ, Nhắn về đơn này, Đặt lại."
      todos={[
        'Đọc R-02 (public_id) hoặc đơn của chính khách; cập nhật bằng Supabase Realtime, dự phòng polling 15 giây.',
        'Nhúng C-06 khi đơn đang ở request / awaiting_customer.',
        'Nút Xin huỷ luôn cho phép khi new hoặc request (R-03, hỏi lý do, gắn cờ muộn).',
        'Nhãn trạng thái dùng mã DDMM-NNN (Q-10), không dùng #A012.',
      ]}
    />
  )
}
