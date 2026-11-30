import { Placeholder } from '@/components/Placeholder'

/** C-08 — Đăng nhập, đăng ký (/login). */
export function C08Login() {
  return (
    <Placeholder
      code="C-08"
      title="Đăng nhập"
      summary="SĐT + PIN 6 số qua Supabase Auth (email giả <sđt>@phone.local, PIN làm mật khẩu)."
      todos={[
        'Đăng ký: SĐT, tên, PIN nhập hai lần. Đăng nhập: SĐT + PIN.',
        'Lỗi: sai PIN (báo số lần còn lại), khoá 15 phút, SĐT đã đăng ký, must_change_pin.',
        'Nút Facebook ẩn sau cờ tính năng (phase 2).',
        'Sau đăng nhập: xin quyền thông báo theo mục 2.8 (hộp thoại của web trước).',
      ]}
    />
  )
}
