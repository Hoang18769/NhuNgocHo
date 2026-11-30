import { Placeholder } from '@/components/Placeholder'

/** C-16 — Trạng thái cửa hàng (banner và trang). */
export function C16ShopStatus() {
  return (
    <Placeholder
      code="C-16"
      title="Trạng thái quán"
      summary="Đóng cửa hoặc tạm ngưng kèm giờ mở lại dự kiến; nút Báo tôi khi mở lại."
      todos={[
        'Dùng chung cho banner ở C-01 và trang riêng.',
        'Giờ mở lại lấy từ paused_until / giờ mở cửa trong v_public_settings.',
      ]}
    />
  )
}
