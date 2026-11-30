import type { ChoiceDraft } from '@/data/menuAdmin'

/**
 * Sửa danh sách lựa chọn của một nhóm variant: tên, phụ thu, mặc định, bật/tắt.
 * Dùng chung cho form món (A-06) và form mẫu (A-07).
 */
export function ChoiceEditor({
  choices,
  onChange,
}: {
  choices: ChoiceDraft[]
  onChange: (choices: ChoiceDraft[]) => void
}) {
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
      {choices.map((choice, index) => (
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
              <button type="button" className="button button--ghost" onClick={() => remove(index)}>
                Xoá
              </button>
            </div>
          </div>
        </div>
      ))}
      <div>
        <button type="button" className="button button--secondary" onClick={add}>
          + Thêm lựa chọn
        </button>
      </div>
    </div>
  )
}
