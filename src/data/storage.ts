import { supabase } from '@/lib/supabase'

const BUCKET = 'product-images'
/** Mục tiêu sau nén: ~300KB theo spec A-06. */
const TARGET_BYTES = 300 * 1024
/** Cạnh dài tối đa của lần thử đầu. */
const START_EDGE = 1200
/** Sàn: dưới mức này ảnh quá nhoè, không hạ tiếp. */
const MIN_EDGE = 480
/** Chất lượng thấp nhất còn chấp nhận được. */
const MIN_QUALITY = 0.4

/**
 * Nén ảnh phía client (spec A-06). Chấp nhận mọi kích thước đầu vào: ảnh 20MB
 * từ điện thoại vẫn ra được bản ≤300KB bằng cách thu cạnh và hạ chất lượng dần.
 * Chỉ trả ảnh lớn hơn mục tiêu khi đã chạm sàn (MIN_EDGE + MIN_QUALITY).
 */
export async function compressImage(file: File): Promise<Blob> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Tệp đã chọn không phải ảnh.')
  }

  const bitmap = await createImageBitmap(file)
  const sourceEdge = Math.max(bitmap.width, bitmap.height)

  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d')
  if (!context) {
    bitmap.close()
    throw new Error('Trình duyệt không hỗ trợ xử lý ảnh.')
  }

  let smallest: Blob | null = null
  let edge = Math.min(START_EDGE, sourceEdge)

  // Thu nhỏ dần; mỗi mức thử vài chất lượng. Dừng ngay khi đạt mục tiêu.
  while (edge >= MIN_EDGE) {
    const scale = edge / sourceEdge
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    context.clearRect(0, 0, canvas.width, canvas.height)
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)

    for (const quality of [0.85, 0.75, 0.65, 0.55, MIN_QUALITY]) {
      const blob = await toBlob(canvas, quality)
      if (!blob) continue
      if (!smallest || blob.size < smallest.size) smallest = blob
      if (blob.size <= TARGET_BYTES) {
        bitmap.close()
        return blob
      }
    }

    // Ảnh gốc vốn đã nhỏ hơn mục tiêu thì không cần thu thêm.
    if (sourceEdge <= MIN_EDGE) break
    edge = Math.floor(edge * 0.75)
  }

  bitmap.close()
  if (!smallest) throw new Error('Không nén được ảnh này.')
  // Đã chạm sàn mà vẫn lớn: trả bản nhỏ nhất đạt được.
  return smallest
}

function toBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', quality))
}

function extensionFor(type: string): string {
  if (type === 'image/png') return 'png'
  if (type === 'image/jpeg') return 'jpg'
  return 'webp'
}

/**
 * Upload ảnh lên bucket `product-images`, trả URL công khai để ghi vào
 * products.image_url hoặc shop_settings.payment_qr_image_url.
 * `prefix` tách nhóm tệp (ví dụ `payment-qr`); tên ngẫu nhiên nên không ghi đè
 * ảnh khác và trình duyệt cache được.
 */
export async function uploadProductImage(file: File, prefix = ''): Promise<string> {
  const blob = await compressImage(file)
  const folder = prefix ? `${prefix.replace(/^\/+|\/+$/g, '')}/` : ''
  const path = `${folder}${crypto.randomUUID()}.${extensionFor(blob.type || file.type)}`

  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, {
    contentType: blob.type || 'image/webp',
    cacheControl: '31536000',
    upsert: false,
  })
  if (error) throw new Error(error.message)

  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path)
  if (!data.publicUrl) throw new Error('Không lấy được địa chỉ ảnh sau khi tải lên.')
  return data.publicUrl
}
