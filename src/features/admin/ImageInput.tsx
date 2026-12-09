import { useId, useState, type ClipboardEvent } from 'react'
import { friendlyDataError } from '@/lib/errors'

const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp']
/** Giới hạn tệp gốc trước khi nén; ảnh điện thoại thường dưới 10MB. */
const MAX_BYTES = 20 * 1024 * 1024

type Props = {
  /** URL ảnh đang lưu. Null = chưa có ảnh. */
  value: string | null
  /** Trả URL mới sau khi tải lên, hoặc null khi bỏ ảnh. */
  onChange: (url: string | null) => void
  /** Hàm tải ảnh lên Storage, trả URL công khai. */
  upload: (file: File) => Promise<string>
  label: string
  hint?: string
  disabled?: boolean
}

function isAcceptedImage(file: File): boolean {
  if (ACCEPTED_TYPES.includes(file.type)) return true
  // Một số trình duyệt trả type rỗng cho ảnh dán từ clipboard.
  return file.type === '' && /\.(jpe?g|png|webp)$/i.test(file.name)
}

/**
 * Ô ảnh dùng chung cho A-06 (ảnh món) và A-08 (QR MoMo).
 * Nhận tệp từ hộp chọn hoặc ảnh dán từ clipboard, nén rồi tải lên.
 * Chỉ đổi ảnh khi tải thành công, nên ảnh hiện tại được giữ nếu tải lỗi.
 */
export function ImageInput({ value, onChange, upload, label, hint, disabled = false }: Props) {
  const inputId = useId()
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleFile(file: File | undefined) {
    if (!file || uploading || disabled) return
    setError(null)

    if (!isAcceptedImage(file)) {
      setError('Chỉ nhận ảnh JPG, PNG hoặc WebP.')
      return
    }
    if (file.size > MAX_BYTES) {
      setError('Ảnh lớn hơn 20MB. Chọn ảnh nhỏ hơn rồi thử lại.')
      return
    }

    setUploading(true)
    try {
      const url = await upload(file)
      onChange(url)
    } catch (err) {
      setError(friendlyDataError(err))
    } finally {
      setUploading(false)
    }
  }

  function handlePaste(event: ClipboardEvent<HTMLDivElement>) {
    if (uploading || disabled) return
    const items = event.clipboardData?.items
    if (!items) return

    for (const item of Array.from(items)) {
      if (item.kind !== 'file' || !item.type.startsWith('image/')) continue
      const file = item.getAsFile()
      if (!file) continue
      event.preventDefault()
      void handleFile(file)
      return
    }
  }

  return (
    <div
      className="admin-image-input"
      onPaste={handlePaste}
      tabIndex={0}
      role="group"
      aria-label={`${label}: chọn tệp hoặc dán ảnh`}
      aria-busy={uploading}
    >
      <div className="admin-image-field">
        {value ? (
          <img className="admin-image-preview" src={value} alt={label} />
        ) : (
          <span className="admin-image-preview admin-image-preview--empty" aria-hidden="true">
            ?
          </span>
        )}
        <div className="admin-image-field__actions">
          <label className="button button--secondary admin-file-button">
            {uploading ? 'Đang tải…' : value ? 'Đổi ảnh' : 'Chọn ảnh'}
            <input
              id={inputId}
              type="file"
              accept={ACCEPTED_TYPES.join(',')}
              className="admin-file-input"
              onChange={(event) => {
                const file = event.target.files?.[0]
                event.target.value = ''
                void handleFile(file)
              }}
              disabled={disabled || uploading}
            />
          </label>
          {value ? (
            <button
              type="button"
              className="button button--ghost"
              onClick={() => {
                setError(null)
                onChange(null)
              }}
              disabled={disabled || uploading}
            >
              Bỏ ảnh
            </button>
          ) : null}
        </div>
      </div>
      <p className="admin-field__hint">
        {hint ??
          'Chọn tệp JPG, PNG hoặc WebP (tối đa 20MB) hoặc dán ảnh bằng Ctrl/Cmd+V. Ảnh tự nén còn khoảng 300KB trước khi tải lên.'}
      </p>
      {error ? (
        <p className="admin-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  )
}
