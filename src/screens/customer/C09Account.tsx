import { Placeholder } from '@/components/Placeholder'

/** C-09 — Tài khoản (/account). */
export function C09Account() {
  return (
    <Placeholder
      code="C-09"
      title="Tài khoản"
      summary="Tên, SĐT, đổi PIN, nhãn trạng thái tài khoản, sổ địa chỉ."
      todos={[
        'Nhãn: "Chờ quán xác minh" / "Đã xác minh"; disputed chỉ hiện "Liên hệ quán".',
        'Sổ địa chỉ: thêm, sửa, xoá, đặt mặc định, ghim vị trí (OpenStreetMap, Q-04).',
        'Khoảng cách tính từ toạ độ quán bằng Haversine, đường chim bay.',
      ]}
    />
  )
}
