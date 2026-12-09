import { useState } from 'react'
import type { ChoiceDraft } from '@/data/menuAdmin'
import { choiceFinalPrice, deltaFromFinalPrice } from '@/lib/pricing'
import { formatVnd, parseVndInput } from '@/lib/money'

/**
 * Sửa danh sách lựa chọn của một nhóm variant: tên, phụ thu, mặc định, bật/tắt.
 * Dùng chung cho form món (A-06) và form mẫu (A-07).
 *
 * FR-37: hiện giá cuối (giá gốc + phụ thu) và cho nhập theo giá cuối.
 */
export function ChoiceEditor({
  choices,
  onChange,
  basePrice,
}: {
  choices: ChoiceDraft[]
  onChange: (choices: ChoiceDraft[]) => void
  /** Giá gốc của món; có thì mới hiện cột giá cuối. */
  basePrice?: number
}) {
  // Ô giá cuối đang gõ dở, giữ nguyên chuỗi để không nuốt dấu khi gõ.
  const [finalInputs, setFinalInputs] = useState<Record<number, string>>({})

  function update(index: number, patch: Partial<ChoiceDraft>) {
    onChange(choices.map((choice, i) => (i === index ? { ...choice, ...patch } : choice)))
  }

  function setDefault(index: number) {
    onChange(
      choices.map((choice, i) => ({
        ...choice,
        is_default: i === index ? !choice.is_default : false,
      })),
    )
  }

  function remove(index: number) {
    setFinalInputs((prev) => {
      const next = { ...prev }
      delete next[index]
      return next
    })
    onChange(choices.filter((_, i) => i !== index))
  }

  function add() {
    onChange([
      ...choices,
      { name: '', price_delta: 0, is_default: choices.length === 0, is_available: true },
    ])
  }

  return (
    <div className="admin-list">
      {choices.map((choice, index) => {
        const finalPrice =
          basePrice === undefined ? null : choiceFinalPrice(basePrice, choice.price_delta)
        const finalValue = finalInputs[index] ?? (finalPrice === null ? '' : String(finalPrice))

        return (
          <div className="admin-row" key={choice.id ?? `new-${index}`}>
            <div className="admin-row__main" style={{ display: 'grid', gap: '6px' }}>
              <input
                className="admin-input"
                value={choice.name}
                onChange={(event) => update(index, { name: event.target.value })}
                placeholder="Tên lựa chọn"
                aria-label={`Tên lựa chọn ${index + 1}`}
              />
              <div className="admin-toolbar" style={{ gap: '8px' }}>
                <input
                  className="admin-input"
                  type="number"
                  value={choice.price_delta}
                  onChange={(event) => update(index, { price_delta: Number(event.target.value) })}
                  aria-label={`Phụ thu lựa chọn ${index + 1}`}
                  style={{ maxWidth: '160px' }}
                />
                <span className="admin-field__hint">phụ thu (đ)</span>
                <label className="admin-checkbox">
                  <input
                    type="radio"
                    name={`default-${choices[0]?.id ?? 'group'}`}
                    checked={choice.is_default}
                    onChange={() => setDefault(index)}
                  />
                  Mặc định
                </label>
                <label className="admin-checkbox">
                  <input
                    type="checkbox"
                    checked={choice.is_available}
                    onChange={(event) => update(index, { is_available: event.target.checked })}
                  />
                  Còn bán
                </label>
                <button
                  type="button"
                  className="button button--ghost"
                  onClick={() => remove(index)}
                >
                  Xoá
                </button>
              </div>

              {basePrice === undefined ? null : (
                <div className="admin-toolbar" style={{ gap: '8px' }}>
                  <input
                    className="admin-input"
                    inputMode="numeric"
                    value={finalValue}
                    onChange={(event) => {
                      const raw = event.target.value
                      setFinalInputs((prev) => ({ ...prev, [index]: raw }))
                      const parsed = parseVndInput(raw)
                      const delta =
                        parsed === null ? null : deltaFromFinalPrice(basePrice, parsed)
                      if (delta !== null) update(index, { price_delta: delta })
                    }}
                    aria-label={`Giá cuối lựa chọn ${index + 1}`}
                    style={{ maxWidth: '160px' }}
                  />
                  <span className="admin-field__hint">
                    giá cuối (đ) · menu giấy ghi {finalPrice === null ? '—' : formatVnd(finalPrice)}
                  </span>
                  {parseVndInput(finalValue) !== null &&
                  deltaFromFinalPrice(basePrice, parseVndInput(finalValue) as number) === null ? (
                    <span className="admin-error">Giá cuối thấp hơn giá gốc</span>
                  ) : null}
                </div>
              )}
            </div>
          </div>
        )
      })}
      <div>
        <button type="button" className="button button--secondary" onClick={add}>
          + Thêm lựa chọn
        </button>
      </div>
    </div>
  )
}
