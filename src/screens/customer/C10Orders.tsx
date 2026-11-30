import { Placeholder } from '@/components/Placeholder'

/** C-10 — Đơn đã đặt (/orders). */
export function C10Orders() {
  return (
    <Placeholder
      code="C-10"
      title="Đơn đã đặt"
      summary="Danh sách đơn (mã, ngày, trạng thái, tổng), lọc theo trạng thái, nút Đặt lại, thống kê nhỏ cho khách."
      todos={[
        'Thống kê: số đơn, tổng chi, món hay đặt.',
        'Đặt lại: đưa món vào giỏ nhưng phải kiểm tra giá hiện tại.',
      ]}
    />
  )
}
