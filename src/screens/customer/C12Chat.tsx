import { Placeholder } from '@/components/Placeholder'

/** C-12 — Chat (nút nổi, /chat). */
export function C12Chat() {
  return (
    <Placeholder
      code="C-12"
      title="Chat"
      summary="Luồng tin nhắn, ô nhập tối đa 1000 ký tự, chip tham chiếu đơn hoặc món, tin của quán có nhãn Quán."
      todos={[
        'Gửi qua R-07 (khách) hoặc R-08 (vãng lai); không sửa hay xoá tin.',
        'Vãng lai: banner "Tin nhắn tự xoá sau 24 giờ".',
        'Realtime + giới hạn tần suất gửi.',
      ]}
    />
  )
}
