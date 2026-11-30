import { Placeholder } from '@/components/Placeholder'

/** C-14 — Góp ý (/feedback). */
export function C14Feedback() {
  return (
    <Placeholder
      code="C-14"
      title="Góp ý"
      summary="Nội dung tối đa 2000 ký tự, chọn số sao (tuỳ chọn), gắn với đơn gần nhất (tuỳ chọn), liên hệ nếu là vãng lai."
      todos={[
        'Insert trực tiếp vào bảng feedback (RLS cho phép), không cần RPC.',
        'Chống spam bằng Cloudflare Turnstile.',
      ]}
    />
  )
}
