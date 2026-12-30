import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { Eye, EyeOff, ChevronDown, ChevronUp, GripVertical } from 'lucide-react'
import {
  BILL_SIZES,
  BILL_SIZE_LABELS,
  moveSection,
  nearestIndexByY,
  reorderSections,
  sectionLabel,
  toggleSectionHidden,
  type BillSectionId,
  type BillTemplate,
} from '@/lib/billTemplate'
import type { BillDoc } from './bill'
import { renderBillPreview } from './billCanvas'

/**
 * Sửa mẫu hoá đơn ở A-08 (FR-51, D-67): thông tin quán, kích thước, thứ tự khối
 * kéo thả được và ảnh xem trước cập nhật ngay. Chỉ dùng dữ liệu giả (S-11).
 */

/** Ảnh xem trước cùng bề rộng; 3 mức kích thước khác nhau bằng cỡ chữ. */
const PREVIEW_MAX_WIDTH = 320

const SAMPLE_BILL_DOC: BillDoc = {
  code: '0000-001',
  typeLabel: 'Giao đi',
  createdAt: '20/12/2026 18:30',
  timeLabel: 'Giao 19:00',
  customerName: 'Khách giả',
  customerPhone: '0900 000 000',
  deliveryRecipient: 'Người nhận giả · 0900 000 001',
  deliveryAddress: '1 Đường Giả, Phường Giả',
  locateNote: 'Cổng xanh',
  items: [
    { qty: 1, name: 'Cơm gà nướng', detail: 'Lớn · + Trứng chiên', amount: 60000 },
    { qty: 2, name: 'Kimbap chiên', detail: '', amount: 60000 },
  ],
  subtotal: 120000,
  deliveryFee: 10000,
  adjustments: [{ label: 'Giảm giá giả', amount: -5000 }],
  total: 125000,
  payment: 'Tiền mặt · Chưa thu',
  note: 'Ít cay (ghi chú giả)',
}

type DragState = {
  id: BillSectionId
  pointerId: number
}

type PreviewState = {
  url: string
  height: number
  blocks: { id: BillSectionId; top: number; height: number }[]
}

function buildPreview(template: BillTemplate): PreviewState | null {
  try {
    const { canvas, layout } = renderBillPreview(SAMPLE_BILL_DOC, template)
    return {
      url: canvas.toDataURL('image/png'),
      height: layout.height,
      blocks: layout.blocks.map((block) => ({
        id: block.id,
        top: block.top,
        height: block.height,
      })),
    }
  } catch {
    return null
  }
}

export type BillTemplateEditorProps = {
  value: BillTemplate
  onChange: (updater: (prev: BillTemplate) => BillTemplate) => void
}

export function BillTemplateEditor({ value, onChange }: BillTemplateEditorProps) {
  const listRef = useRef<HTMLOListElement | null>(null)
  const dragRef = useRef<DragState | null>(null)
  const [draggingId, setDraggingId] = useState<BillSectionId | null>(null)
  const [hoveredId, setHoveredId] = useState<BillSectionId | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const preview = useMemo(() => buildPreview(value), [value])
  const activeId = draggingId ?? hoveredId

  function update(patch: Partial<BillTemplate>) {
    onChange((prev) => ({ ...prev, ...patch }))
  }

  function startDrag(event: ReactPointerEvent<HTMLButtonElement>, id: BillSectionId) {
    if (typeof event.button === 'number' && event.button !== 0) return
    const pointerId = typeof event.pointerId === 'number' ? event.pointerId : 1
    dragRef.current = { id, pointerId }
    setDraggingId(id)
    const handle = event.currentTarget
    if (typeof handle.setPointerCapture === 'function') {
      try {
        handle.setPointerCapture(pointerId)
      } catch {
        // Trình duyệt/test không hỗ trợ pointer capture vẫn kéo được trong danh sách.
      }
    }
  }

  function moveDrag(event: ReactPointerEvent<HTMLButtonElement>, id: BillSectionId) {
    const drag = dragRef.current
    if (!drag || drag.id !== id) return
    if (typeof event.pointerId === 'number' && event.pointerId !== drag.pointerId) return
    const list = listRef.current
    if (!list) return
    const items = Array.from(list.children) as HTMLElement[]
    if (items.length === 0) return
    const rects = items.map((item) => {
      const rect = item.getBoundingClientRect()
      return { top: rect.top, height: rect.height }
    })
    const target = nearestIndexByY(rects, event.clientY)
    const current = value.sections.indexOf(id)
    if (current < 0 || target === current) return
    setAnnouncement(`${sectionLabel(id)} đã chuyển tới vị trí ${target + 1} trên hoá đơn.`)
    onChange((prev) => {
      const from = prev.sections.indexOf(id)
      if (from < 0 || from === target) return prev
      return { ...prev, sections: reorderSections(prev.sections, from, target) }
    })
  }

  function endDrag(id: BillSectionId) {
    const drag = dragRef.current
    if (!drag || drag.id !== id) return
    dragRef.current = null
    setDraggingId(null)
  }

  return (
    <div className="admin-bill-template__layout">
      <div className="admin-bill-template__fields">
        <div className="admin-bill-template__grid">
          <div className="admin-field">
            <label className="admin-field__label" htmlFor="bill-shop-name">
              Tên quán
            </label>
            <input
              id="bill-shop-name"
              className="admin-input"
              value={value.shopName}
              onChange={(event) => update({ shopName: event.target.value })}
            />
          </div>
          <div className="admin-field">
            <label className="admin-field__label" htmlFor="bill-shop-phone">
              SĐT quán
            </label>
            <input
              id="bill-shop-phone"
              className="admin-input"
              value={value.shopPhone}
              onChange={(event) => update({ shopPhone: event.target.value })}
            />
          </div>
          <div className="admin-field admin-bill-template__wide">
            <label className="admin-field__label" htmlFor="bill-shop-address">
              Địa chỉ quán
            </label>
            <input
              id="bill-shop-address"
              className="admin-input"
              value={value.shopAddress}
              onChange={(event) => update({ shopAddress: event.target.value })}
            />
          </div>
          <div className="admin-field admin-bill-template__wide">
            <label className="admin-field__label" htmlFor="bill-footer">
              Lời cảm ơn
            </label>
            <input
              id="bill-footer"
              className="admin-input"
              value={value.footer}
              onChange={(event) => update({ footer: event.target.value })}
            />
          </div>
        </div>

        <div className="admin-field">
          <span className="admin-field__label">Kích thước</span>
          <div className="admin-bill-template__sizes" role="group" aria-label="Kích thước hoá đơn">
            {BILL_SIZES.map((size) => (
              <button
                key={size}
                type="button"
                className={`button button--sm ${
                  value.size === size ? 'button--primary' : 'button--secondary'
                }`}
                aria-pressed={value.size === size}
                onClick={() => update({ size })}
              >
                {BILL_SIZE_LABELS[size]}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="admin-bill-template__preview">
        <div className="admin-bill-template__preview-head">
          <span className="admin-bill-template__preview-title">Xem trước</span>
          <span className="admin-bill-template__preview-meta">
            Đơn giả · {BILL_SIZE_LABELS[value.size]}
          </span>
        </div>
        {preview ? (
          <div className="admin-bill-template__stage">
            <div
              className="admin-bill-template__paper"
              style={{ maxWidth: PREVIEW_MAX_WIDTH }}
            >
              <img
                className="admin-bill-template__preview-img"
                src={preview.url}
                alt="Xem trước hoá đơn"
              />
              {preview.blocks.map((block) => {
                const position = value.sections.indexOf(block.id)
                const isActive = activeId === block.id
                return (
                  <span
                    key={block.id}
                    className={`admin-bill-template__marker${isActive ? ' is-active' : ''}`}
                    style={{
                      top: `${(block.top / preview.height) * 100}%`,
                      height: `${(block.height / preview.height) * 100}%`,
                    }}
                    data-preview-section={block.id}
                    aria-hidden="true"
                  >
                    <span className="admin-bill-template__marker-num">
                      {position >= 0 ? position + 1 : '?'}
                    </span>
                  </span>
                )
              })}
            </div>
          </div>
        ) : (
          <p className="admin-field__hint">Không xem trước được trên thiết bị này.</p>
        )}
        <p className="admin-field__hint">
          Ảnh xem trước dùng đơn giả, cập nhật theo thứ tự khối, kích thước và nội dung. Bấm “Lưu
          mẫu hoá đơn” để áp dụng khi in.
        </p>
      </div>

      <div className="admin-field admin-bill-template__order">
        <span className="admin-field__label" id="bill-sections-label">
          Thứ tự khối trên hoá đơn
        </span>
        <p className="admin-field__hint">
          Kéo tay nắm để đổi thứ tự, nút lên/xuống để dịch chuyển, nút con mắt để ẩn/hiện khối
          trên hoá đơn. Ảnh xem trước đổi theo ngay.
        </p>
        <ol
          className="admin-bill-template__sections"
          ref={listRef}
          aria-labelledby="bill-sections-label"
        >
          {value.sections.map((id, index) => {
            const label = sectionLabel(id)
            const isDragging = draggingId === id
            const isActive = activeId === id
            const isHidden = value.hidden.includes(id)
            return (
              <li
                key={id}
                data-section-id={id}
                data-hidden={isHidden ? 'true' : 'false'}
                className={`admin-bill-template__section${isActive ? ' is-active' : ''}${
                  isDragging ? ' is-dragging' : ''
                }${isHidden ? ' is-hidden' : ''}`}
                onPointerEnter={() => setHoveredId(id)}
                onPointerLeave={() => setHoveredId((cur) => (cur === id ? null : cur))}
                onFocusCapture={() => setHoveredId(id)}
                onBlurCapture={() => setHoveredId((cur) => (cur === id ? null : cur))}
              >
                <button
                  type="button"
                  className="admin-bill-template__handle"
                  aria-label={`Kéo để đổi thứ tự: ${label}`}
                  title="Kéo để đổi thứ tự"
                  onPointerDown={(event) => startDrag(event, id)}
                  onPointerMove={(event) => moveDrag(event, id)}
                  onPointerUp={() => endDrag(id)}
                  onPointerCancel={() => endDrag(id)}
                  onLostPointerCapture={() => endDrag(id)}
                >
                  <GripVertical size={18} aria-hidden="true" />
                </button>
                <span className="admin-bill-template__section-index" aria-hidden="true">
                  {index + 1}
                </span>
                <span className="admin-bill-template__section-label">
                  {label}
                  {isHidden ? <span className="admin-bill-template__section-hidden"> · Ẩn</span> : null}
                </span>
                <span className="admin-bill-template__section-actions">
                  <button
                    type="button"
                    className="button button--ghost button--sm"
                    aria-label={isHidden ? `Hiện ${label}` : `Ẩn ${label}`}
                    title={isHidden ? `Hiện ${label}` : `Ẩn ${label}`}
                    aria-pressed={isHidden}
                    onClick={() =>
                      onChange((prev) => ({
                        ...prev,
                        hidden: toggleSectionHidden(prev.hidden, id),
                      }))
                    }
                  >
                    {isHidden ? <Eye size={16} aria-hidden="true" /> : <EyeOff size={16} aria-hidden="true" />}
                  </button>
                  <button
                    type="button"
                    className="button button--ghost button--sm"
                    aria-label={`Đưa ${label} lên`}
                    title={`Đưa ${label} lên`}
                    disabled={index === 0}
                    onClick={() =>
                      onChange((prev) => ({
                        ...prev,
                        sections: moveSection(prev.sections, index, -1),
                      }))
                    }
                  >
                    <ChevronUp size={16} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="button button--ghost button--sm"
                    aria-label={`Đưa ${label} xuống`}
                    title={`Đưa ${label} xuống`}
                    disabled={index === value.sections.length - 1}
                    onClick={() =>
                      onChange((prev) => ({
                        ...prev,
                        sections: moveSection(prev.sections, index, 1),
                      }))
                    }
                  >
                    <ChevronDown size={16} aria-hidden="true" />
                  </button>
                </span>
              </li>
            )
          })}
        </ol>
        <p className="sr-only" role="status" aria-live="polite">
          {announcement}
        </p>
      </div>
    </div>
  )
}
