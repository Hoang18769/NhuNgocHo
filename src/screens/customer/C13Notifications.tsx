import { Placeholder } from '@/components/Placeholder'

/** C-13 — Thông báo (/notifications). */
export function C13Notifications() {
  return (
    <Placeholder
      code="C-13"
      title="Thông báo"
      summary="Danh sách notifications, đánh dấu đã đọc (R-06), công tắc push, hướng dẫn thêm PWA lên màn hình chính cho iPhone."
      todos={[
        'Luôn có dự phòng: realtime khi đang mở trang + trung tâm thông báo.',
        'iPhone chưa cài PWA: hiện hướng dẫn "Thêm vào màn hình chính" thay vì gọi hộp thoại trình duyệt.',
      ]}
    />
  )
}
