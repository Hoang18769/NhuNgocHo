import { useEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ChevronDown, Minus, Plus, Search, Trash2, X } from 'lucide-react'
import { AdminPageHeader } from '@/components/admin/AdminPageHeader'
import { ScreenState } from '@/components/ScreenState'
import { Modal } from '@/components/ui/Modal'
import { fetchAdminMenu } from '@/data/menuAdmin'
import { fetchOrder } from '@/data/orders'
import type { OrderDetail } from '@/data/orders'
import { createAdminOrder } from '@/data/orderEntry'
import {
  addQuickOrderItem,
  fetchQuickOrderItems,
  removeQuickOrderItem,
} from '@/data/quickOrderItems'
import type { CreatedOrder } from '@/data/orderEntry'
import {
  addProductLine,
  availableProducts,
  buildAdminOrderInput,
  createQuickLine,
  effectiveGroups,
  evaluateAdjustments,
  lineChoiceErrors,
  lineOptionSummary,
  lineSignature,
  MAX_ADJUSTMENTS,
  pinnedProducts,
  quickLineTotal,
  quickLineUnitPrice,
  quickOrderSubtotal,
  recommendProducts,
  toggleLineChoice,
  toggleLineTopping,
  toppingsForProduct,
} from '@/features/admin/orderEntryModel'
import type {
  QuickAdjustmentRow,
  QuickLine,
  QuickOrderMenu,
} from '@/features/admin/orderEntryModel'
import {
  clearOrderEntryDraft,
  loadOrderEntryDraft,
  saveOrderEntryDraft,
  type OrderEntryDraft,
} from '@/features/admin/orderEntryDraft'
import { friendlyDataError } from '@/lib/errors'
import { formatVnd, formatVndCompact } from '@/lib/money'
import { notifyError, notifyOrderSaved } from '@/lib/notify'
import { printOrderBill } from '@/features/admin/billShare'
import { useBillTemplate } from '@/features/admin/useBillTemplate'
import {
  PAYMENT_METHOD_LABELS,
  nextPaymentMethod,
  type PaymentMethod,
} from '@/lib/payment'
import type { Product } from '@/data/menuAdmin'

type SavingMode = 'complete' | 'queue'

function createAdjustmentRow(key: string): QuickAdjustmentRow {
  return { key, amountText: '', label: '' }
}

function maxKeyCounter(keys: string[], prefix: string): number {
  let max = 0
  const pattern = new RegExp(`^${prefix}-(\\d+)$`)
  for (const key of keys) {
    const match = pattern.exec(key)
    if (match) max = Math.max(max, Number(match[1]))
  }
  return max
}

const STATUS_TEXT: Record<CreatedOrder['status'], string> = {
  completed: 'Đã hoàn tất',
  new: 'Trong hàng đợi',
  request: 'Yêu cầu',
  cancelled: 'Đã huỷ',
}

function newIdempotencyKey(): string {
  const random =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`
  return `admin:${random}`
}

/**
 * A-16 — Bấm đơn nhanh (/admin/order-entry).
 * FR-50 / BR-61…BR-64 / AC-30 (D-55): quán nhập nhanh đơn dine_in khách lẻ.
 * Nút chính lưu completed + đã thu để vào thống kê ngay; nút phụ lưu vào hàng
 * đợi (new). Giá cuối cùng do RPC `admin_create_order` tính lại.
 */
export function A16OrderEntry() {
  const navigate = useNavigate()
  const [menu, setMenu] = useState<QuickOrderMenu | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const [lines, setLines] = useState<QuickLine[]>([])
  // Chỉ một dòng đang mở tuỳ chọn (accordion): chọn từ tìm kiếm thì mở rộng,
  // chọn món nhanh thì thu gọn; bấm Xong / gõ tìm món khác thì thu gọn.
  const [expandedKey, setExpandedKey] = useState<string | null>(null)
  const [quickIds, setQuickIds] = useState<number[]>([])
  // Hàng Món nhanh mặc định thu gọn; bấm tiêu đề để mở/thu.
  const [quickExpanded, setQuickExpanded] = useState(false)
  const [quickLoadError, setQuickLoadError] = useState<string | null>(null)
  const [quickReloadKey, setQuickReloadKey] = useState(0)
  const [quickModalOpen, setQuickModalOpen] = useState(false)
  const [quickDraft, setQuickDraft] = useState<number[]>([])
  const [quickPickerQuery, setQuickPickerQuery] = useState('')
  const [quickSaving, setQuickSaving] = useState(false)
  const [quickError, setQuickError] = useState<string | null>(null)
  const [contactName, setContactName] = useState('')
  const [note, setNote] = useState('')
  // Phụ thu/giảm giá mặc định trống; bấm “+ Thêm khoản” mới hiện dòng đầu.
  const [adjustments, setAdjustments] = useState<QuickAdjustmentRow[]>([])
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash')
  const [paid, setPaid] = useState(true)
  // Đơn nháp chưa lưu đọc từ bộ nhớ cục bộ: hỏi Tiếp tục / Đơn mới trước khi nhập.
  const [pendingDraft, setPendingDraft] = useState<OrderEntryDraft | null>(() =>
    loadOrderEntryDraft(),
  )

  const [saving, setSaving] = useState<SavingMode | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [created, setCreated] = useState<CreatedOrder | null>(null)
  const [createdDetail, setCreatedDetail] = useState<OrderDetail | null>(null)
  const [createdDetailLoading, setCreatedDetailLoading] = useState(false)
  const [createdDetailError, setCreatedDetailError] = useState<string | null>(null)
  const [printingBill, setPrintingBill] = useState(false)
  const createdLoadRef = useRef(0)
  const { templateRef } = useBillTemplate()

  const searchRef = useRef<HTMLInputElement>(null)
  const noteRef = useRef<HTMLTextAreaElement>(null)
  const savingRef = useRef(false)
  const lineCounterRef = useRef(0)
  const adjustmentCounterRef = useRef(0)
  const idempotencyRef = useRef<{ signature: string; key: string } | null>(null)

  // Ghi chú đơn là textarea 1 dòng, tự giãn theo nội dung thay vì chiếm sẵn khung lớn.
  useEffect(() => {
    const element = noteRef.current
    if (!element) return
    element.style.height = 'auto'
    const border = element.offsetHeight - element.clientHeight
    element.style.height = `${element.scrollHeight + border}px`
  }, [note, menu])

  // Tự lưu đơn nháp cục bộ sau mỗi thay đổi để đổi route / tải lại không mất.
  useEffect(() => {
    if (pendingDraft !== null) return
    saveOrderEntryDraft({ lines, contactName, note, adjustments, paymentMethod, paid })
  }, [pendingDraft, lines, contactName, note, adjustments, paymentMethod, paid])

  useEffect(() => {
    let cancelled = false
    fetchAdminMenu()
      .then((data) => {
        if (cancelled) return
        setMenu({
          products: data.products,
          variantGroups: data.variantGroups,
          variantChoices: data.variantChoices,
          toppingSuggestions: data.toppingSuggestions,
        })
        setLoadError(null)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setLoadError(friendlyDataError(err))
      })
    return () => {
      cancelled = true
    }
  }, [reloadKey])

  // Hàng Món nhanh tải riêng để lỗi bảng ghim không chặn màn bấm đơn.
  useEffect(() => {
    let cancelled = false
    fetchQuickOrderItems()
      .then((ids) => {
        if (cancelled) return
        setQuickIds(ids)
        setQuickLoadError(null)
      })
      .catch(() => {
        if (cancelled) return
        setQuickLoadError('Không tải được món nhanh.')
      })
    return () => {
      cancelled = true
    }
  }, [quickReloadKey])

  const products = useMemo(() => (menu ? availableProducts(menu) : []), [menu])
  const pinned = useMemo(
    () => (menu ? pinnedProducts(menu, quickIds) : []),
    [menu, quickIds],
  )
  const pickerProducts = useMemo(
    () => (menu ? recommendProducts(menu, quickPickerQuery, 200) : []),
    [menu, quickPickerQuery],
  )
  const trimmedQuery = query.trim()
  const suggestions = useMemo(
    () => (menu && trimmedQuery ? recommendProducts(menu, trimmedQuery) : []),
    [menu, trimmedQuery],
  )
  const active = suggestions.length === 0 ? -1 : Math.min(activeIndex, suggestions.length - 1)

  const subtotal = useMemo(
    () => (menu ? quickOrderSubtotal(menu, lines) : 0),
    [menu, lines],
  )
  const lineErrors = useMemo(() => {
    const map = new Map<string, string[]>()
    if (!menu) return map
    for (const line of lines) {
      const errors = lineChoiceErrors(menu, line)
      if (errors.length > 0) map.set(line.key, errors)
    }
    return map
  }, [menu, lines])
  const hasChoiceErrors = lineErrors.size > 0

  const adjustmentResult = useMemo(
    () => evaluateAdjustments(adjustments, subtotal),
    [adjustments, subtotal],
  )
  const adjustmentError = adjustmentResult.error
  const parsedAdjustments = adjustmentResult.adjustments
  const total = subtotal + adjustmentResult.adjustmentTotal

  const canSave =
    !!menu &&
    lines.length > 0 &&
    !hasChoiceErrors &&
    adjustmentError === null &&
    saving === null

  function handleQueryChange(value: string) {
    setQuery(value)
    setActiveIndex(0)
    // Gõ tìm món khác thì dòng đang mở tuỳ chọn tự thu gọn.
    if (value.trim() !== '') setExpandedKey(null)
  }

  function addProduct(
    product: Product,
    options: { focusSearch?: boolean; expandLine?: boolean } = {},
  ) {
    if (!menu) return
    const { focusSearch = true, expandLine = true } = options
    lineCounterRef.current += 1
    const key = `line-${lineCounterRef.current}`
    // Nếu món trùng dòng sẵn có (gộp số lượng) thì mở rộng đúng dòng được gộp.
    const signature = lineSignature(createQuickLine(menu, product, key))
    const existing = lines.find((line) => lineSignature(line) === signature)
    setLines((current) => addProductLine(menu, current, product, key))
    setExpandedKey(expandLine ? (existing?.key ?? key) : null)
    setQuery('')
    setActiveIndex(0)
    if (focusSearch) searchRef.current?.focus()
  }

  function handleSearchKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (!trimmedQuery) return
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      if (suggestions.length > 0) {
        setActiveIndex(active < 0 ? 0 : (active + 1) % suggestions.length)
      }
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      if (suggestions.length > 0) {
        setActiveIndex(active < 0 ? suggestions.length - 1 : (active - 1 + suggestions.length) % suggestions.length)
      }
    } else if (event.key === 'Enter') {
      event.preventDefault()
      const picked = suggestions[active]
      if (picked) addProduct(picked)
    } else if (event.key === 'Escape') {
      event.preventDefault()
      setQuery('')
      setActiveIndex(0)
    }
  }

  function updateLine(key: string, patch: (line: QuickLine) => QuickLine) {
    setLines((current) => current.map((line) => (line.key === key ? patch(line) : line)))
  }

  function removeLine(key: string) {
    setLines((current) => current.filter((line) => line.key !== key))
    setExpandedKey((current) => (current === key ? null : current))
  }

  function setQuantity(key: string, quantity: number) {
    const next = Math.min(99, Math.max(1, quantity))
    updateLine(key, (line) => ({ ...line, quantity: next }))
  }

  function onToggleChoice(line: QuickLine, groupId: number, choiceId: number) {
    if (!menu) return
    const choiceIds = toggleLineChoice(menu, line, groupId, choiceId)
    updateLine(line.key, (current) => ({ ...current, choiceIds }))
  }

  function onToggleTopping(line: QuickLine, topping: Product) {
    updateLine(line.key, (current) => toggleLineTopping(current, topping))
  }

  function addAdjustmentRow() {
    if (adjustments.length >= MAX_ADJUSTMENTS) return
    adjustmentCounterRef.current += 1
    setAdjustments((current) => [
      ...current,
      createAdjustmentRow(`adj-${adjustmentCounterRef.current}`),
    ])
  }

  function resumeDraft() {
    if (!pendingDraft || !menu) return
    const productIds = new Set(availableProducts(menu).map((product) => product.id))
    const restoredLines: QuickLine[] = pendingDraft.lines
      .filter((line) => productIds.has(line.productId))
      .map((line) => ({
        ...line,
        toppings: line.toppings.filter((topping) =>
          productIds.has(topping.productId),
        ),
      }))
    const restoredAdjustments = pendingDraft.adjustments.map((row) => ({ ...row }))
    lineCounterRef.current = maxKeyCounter(
      restoredLines.map((line) => line.key),
      'line',
    )
    adjustmentCounterRef.current = maxKeyCounter(
      restoredAdjustments.map((row) => row.key),
      'adj',
    )
    setLines(restoredLines)
    setExpandedKey(null)
    setQuery('')
    setActiveIndex(0)
    setContactName(pendingDraft.contactName)
    setNote(pendingDraft.note)
    setAdjustments(restoredAdjustments)
    setPaymentMethod(pendingDraft.paymentMethod)
    setPaid(pendingDraft.paid)
    setPendingDraft(null)
  }

  function startNewOrder() {
    clearOrderEntryDraft()
    lineCounterRef.current = 0
    adjustmentCounterRef.current = 0
    createdLoadRef.current += 1
    setLines([])
    setExpandedKey(null)
    setQuery('')
    setActiveIndex(0)
    setContactName('')
    setNote('')
    setAdjustments([])
    setPaymentMethod('cash')
    setPaid(true)
    setCreated(null)
    setCreatedDetail(null)
    setCreatedDetailError(null)
    setCreatedDetailLoading(false)
    setSubmitError(null)
    setPendingDraft(null)
  }

  function loadCreatedDetail(orderId: number) {
    const requestId = createdLoadRef.current + 1
    createdLoadRef.current = requestId
    setCreatedDetail(null)
    setCreatedDetailError(null)
    setCreatedDetailLoading(true)
    fetchOrder(orderId)
      .then((detail) => {
        if (createdLoadRef.current === requestId) setCreatedDetail(detail)
      })
      .catch((err: unknown) => {
        if (createdLoadRef.current === requestId) {
          setCreatedDetailError(friendlyDataError(err))
        }
      })
      .finally(() => {
        if (createdLoadRef.current === requestId) setCreatedDetailLoading(false)
      })
  }

  async function handlePrintCreated() {
    if (!createdDetail || printingBill) return
    setPrintingBill(true)
    try {
      const result = await printOrderBill(createdDetail, templateRef.current)
      if (result.printedAt) {
        setCreatedDetail((prev) =>
          prev ? { ...prev, printed_at: result.printedAt } : prev,
        )
      }
    } finally {
      setPrintingBill(false)
    }
  }

  function updateAdjustment(key: string, patch: Partial<QuickAdjustmentRow>) {
    setAdjustments((current) =>
      current.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    )
  }

  function removeAdjustment(key: string) {
    setAdjustments((current) => current.filter((row) => row.key !== key))
  }

  function openQuickPicker() {
    setQuickDraft(quickIds)
    setQuickPickerQuery('')
    setQuickError(null)
    setQuickModalOpen(true)
  }

  function toggleQuickDraft(productId: number) {
    setQuickDraft((current) =>
      current.includes(productId)
        ? current.filter((id) => id !== productId)
        : [...current, productId],
    )
  }

  async function saveQuickSelection() {
    if (quickSaving) return
    const toAdd = quickDraft.filter((id) => !quickIds.includes(id))
    const toRemove = quickIds.filter((id) => !quickDraft.includes(id))
    if (toAdd.length === 0 && toRemove.length === 0) {
      setQuickModalOpen(false)
      return
    }
    setQuickSaving(true)
    setQuickError(null)
    try {
      for (const id of toAdd) await addQuickOrderItem(id)
      for (const id of toRemove) await removeQuickOrderItem(id)
      setQuickIds(quickDraft)
      // Vừa ghim/bỏ ghim xong thì mở hàng Món nhanh để thấy kết quả.
      setQuickExpanded(true)
      setQuickModalOpen(false)
    } catch (err) {
      setQuickError(friendlyDataError(err))
      try {
        setQuickIds(await fetchQuickOrderItems())
      } catch {
        // Lỗi tải lại món nhanh không chặn màn bấm đơn.
      }
    } finally {
      setQuickSaving(false)
    }
  }

  async function handleSave(complete: boolean) {
    if (!menu || !canSave || savingRef.current) return
    const signature = JSON.stringify({
      lines: lines.map((line) => ({
        productId: line.productId,
        quantity: line.quantity,
        choiceIds: line.choiceIds,
        toppings: line.toppings.map((topping) => topping.productId),
        note: line.note.trim(),
      })),
      note: note.trim(),
      contactName: contactName.trim(),
      adjustments: parsedAdjustments,
      paymentMethod,
      paid,
      complete,
    })
    if (!idempotencyRef.current || idempotencyRef.current.signature !== signature) {
      idempotencyRef.current = { signature, key: newIdempotencyKey() }
    }

    savingRef.current = true
    setSaving(complete ? 'complete' : 'queue')
    setSubmitError(null)
    setCreated(null)
    createdLoadRef.current += 1
    setCreatedDetail(null)
    setCreatedDetailError(null)
    setCreatedDetailLoading(false)
    try {
      const order = await createAdminOrder(
        buildAdminOrderInput({
          lines,
          note,
          contactName,
          adjustments: parsedAdjustments,
          paymentMethod,
          paid,
          complete,
          idempotencyKey: idempotencyRef.current.key,
        }),
      )
      idempotencyRef.current = null
      clearOrderEntryDraft()
      lineCounterRef.current = 0
      adjustmentCounterRef.current = 0
      setLines([])
      setExpandedKey(null)
      setQuery('')
      setActiveIndex(0)
      setContactName('')
      setNote('')
      setAdjustments([])
      setPaymentMethod('cash')
      setPaid(true)
      setCreated(order)
      loadCreatedDetail(order.orderId)
      notifyOrderSaved(`Đã lưu đơn #${order.code}`, () => {
        navigate(`/admin/orders/${order.orderId}`)
      })
      searchRef.current?.focus()
    } catch (err) {
      const message = friendlyDataError(err)
      setSubmitError(message)
      notifyError(message)
    } finally {
      savingRef.current = false
      setSaving(null)
    }
  }

  if (menu === null) {
    return (
      <section className="admin-page" aria-labelledby="admin-page-title">
        <ScreenState
          state={loadError ? 'error' : 'loading'}
          errorMessage={loadError ?? 'Không tải được menu.'}
          onRetry={() => {
            setLoadError(null)
            setReloadKey((key) => key + 1)
          }}
          loadingLabel="Đang tải menu…"
        />
      </section>
    )
  }

  if (products.length === 0) {
    return (
      <section className="admin-page" aria-labelledby="admin-page-title">
        <ScreenState
          state="empty"
          emptyTitle="Chưa có món nào đang bán"
          emptyDescription="Bật món trong Quản lý món rồi quay lại bấm đơn."
        />
      </section>
    )
  }

  if (pendingDraft !== null) {
    return (
      <section className="admin-page admin-order-entry" aria-labelledby="admin-page-title">
        <AdminPageHeader />
        <div
          className="admin-panel admin-order-entry__draft"
          role="region"
          aria-label="Đơn nháp"
        >
          <h2 className="admin-panel__title">Có đơn nháp chưa hoàn thành</h2>
          <p className="admin-field__hint">
            {pendingDraft.lines.length > 0
              ? `Đơn nháp có ${pendingDraft.lines.length} món chưa lưu.`
              : 'Thông tin đơn nháp chưa lưu.'}
          </p>
          <div className="admin-order-entry__draft-actions">
            <button
              type="button"
              className="button button--primary"
              onClick={resumeDraft}
            >
              Tiếp tục
            </button>
            <button
              type="button"
              className="button button--secondary"
              onClick={startNewOrder}
            >
              Đơn mới
            </button>
          </div>
        </div>
      </section>
    )
  }

  return (
    <section className="admin-page admin-order-entry" aria-labelledby="admin-page-title">
      <AdminPageHeader />

      {created ? (
        <div className="admin-order-entry__saved" role="status">
          <div className="admin-order-entry__saved-text">
            <strong>Đơn vừa lưu: #{created.code}</strong>
            <span>
              {STATUS_TEXT[created.status]} · {formatVnd(created.total)}
              {createdDetail?.printed_at ? (
                <>
                  {' '}
                  <span className="admin-badge admin-badge--editable">Đã in</span>
                </>
              ) : null}
            </span>
          </div>
          <div className="admin-order-entry__saved-actions">
            {createdDetail ? (
              <button
                type="button"
                className="button button--primary button--sm"
                disabled={printingBill}
                onClick={() => void handlePrintCreated()}
              >
                {printingBill ? 'Đang tạo ảnh…' : 'In bill'}
              </button>
            ) : createdDetailError ? (
              <button
                type="button"
                className="button button--secondary button--sm"
                onClick={() => loadCreatedDetail(created.orderId)}
              >
                Tải lại đơn để in
              </button>
            ) : (
              <button
                type="button"
                className="button button--secondary button--sm"
                disabled
              >
                {createdDetailLoading ? 'Đang tải đơn…' : 'Đang chuẩn bị…'}
              </button>
            )}
            <Link
              className="button button--secondary button--sm"
              to={`/admin/orders/${created.orderId}`}
            >
              Mở đơn #{created.code}
            </Link>
          </div>
        </div>
      ) : null}

      <div className="admin-order-entry__search">
        <label className="admin-field__label sr-only" htmlFor="order-entry-search">
          Thêm món
        </label>
        <div className="admin-order-entry__search-box">
          <Search className="admin-order-entry__search-icon" aria-hidden="true" />
          <input
            id="order-entry-search"
            ref={searchRef}
            className="admin-input admin-order-entry__search-input"
            type="search"
            role="combobox"
            aria-label="Thêm món"
            aria-expanded={trimmedQuery !== ''}
            aria-controls="order-entry-suggestions"
            aria-autocomplete="list"
            aria-activedescendant={
              active >= 0 ? `order-entry-suggestion-${suggestions[active]?.id}` : undefined
            }
            placeholder="Tìm món…"
            value={query}
            onChange={(event) => handleQueryChange(event.target.value)}
            onKeyDown={handleSearchKeyDown}
            autoComplete="off"
            autoFocus
            enterKeyHint="done"
          />
          {query ? (
            <button
              type="button"
              className="icon-button admin-order-entry__search-clear"
              aria-label="Xoá tìm kiếm"
              onClick={() => {
                setQuery('')
                setActiveIndex(0)
                searchRef.current?.focus()
              }}
            >
              <X aria-hidden="true" />
            </button>
          ) : null}
        </div>

        {trimmedQuery !== '' ? (
          suggestions.length > 0 ? (
            <div
              id="order-entry-suggestions"
              className="admin-order-entry__suggestions"
              role="listbox"
              aria-label="Gợi ý món"
            >
              {suggestions.map((product, index) => (
                <button
                  key={product.id}
                  id={`order-entry-suggestion-${product.id}`}
                  type="button"
                  role="option"
                  aria-selected={index === active}
                  className={
                    index === active
                      ? 'admin-order-entry__suggestion admin-order-entry__suggestion--active'
                      : 'admin-order-entry__suggestion'
                  }
                  onMouseDown={(event) => event.preventDefault()}
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => addProduct(product)}
                >
                  <span className="admin-order-entry__suggestion-name">{product.name}</span>
                  <span className="admin-order-entry__suggestion-price">
                    {formatVndCompact(product.base_price)}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <p className="admin-order-entry__no-match" role="status">
              Không có món khớp “{trimmedQuery}”.
            </p>
          )
        ) : null}
      </div>

      <section className="admin-order-entry__quick" aria-label="Món nhanh">
        <div className="admin-order-entry__quick-head">
          <button
            type="button"
            className="admin-order-entry__quick-toggle"
            aria-label="Món nhanh"
            aria-expanded={quickExpanded}
            aria-controls={quickExpanded ? 'order-entry-quick-body' : undefined}
            onClick={() => setQuickExpanded((current) => !current)}
          >
            <ChevronDown
              className={
                quickExpanded
                  ? 'admin-order-entry__quick-chevron admin-order-entry__quick-chevron--open'
                  : 'admin-order-entry__quick-chevron'
              }
              aria-hidden="true"
            />
            <span className="admin-panel__title">Món nhanh</span>
            {pinned.length > 0 ? (
              <span className="admin-order-entry__quick-count" aria-hidden="true">
                {pinned.length}
              </span>
            ) : null}
          </button>
          <button
            type="button"
            className="button button--secondary button--sm"
            aria-label="Chọn món nhanh"
            onClick={openQuickPicker}
          >
            Chọn
          </button>
        </div>
        {quickLoadError ? (
          <p className="admin-order-entry__quick-hint">
            {quickLoadError}{' '}
            <button
              type="button"
              className="button button--ghost button--sm"
              onClick={() => {
                setQuickLoadError(null)
                setQuickReloadKey((key) => key + 1)
              }}
            >
              Tải lại
            </button>
          </p>
        ) : quickExpanded ? (
          pinned.length === 0 ? (
            <p id="order-entry-quick-body" className="admin-order-entry__quick-hint">
              Chưa ghim món nào
            </p>
          ) : (
            <div id="order-entry-quick-body" className="admin-order-entry__quick-list">
              {pinned.map((product) => (
                <button
                  key={product.id}
                  type="button"
                  className="admin-order-entry__quick-item"
                  aria-label={`Thêm nhanh ${product.name}`}
                  onClick={() =>
                    addProduct(product, { focusSearch: false, expandLine: false })
                  }
                >
                  <span className="admin-order-entry__quick-name">{product.name}</span>
                  <span className="admin-order-entry__quick-price">
                    {formatVndCompact(product.base_price)}
                  </span>
                </button>
              ))}
            </div>
          )
        ) : null}
      </section>

      <div className="admin-order-entry__lines">
        <div className="admin-order-entry__lines-head">
          <h2 className="admin-panel__title">Trong đơn</h2>
          {lines.length > 0 ? (
            <span className="admin-field__hint">{lines.length} dòng</span>
          ) : null}
        </div>

        {lines.length === 0 ? (
          <p className="admin-order-entry__hint">Chưa có món</p>
        ) : (
          <div className="admin-order-entry__line-list">
            {lines.map((line) => {
              const groups = effectiveGroups(menu, line.productId)
              const toppings = toppingsForProduct(menu, line.productId)
              const errors = lineErrors.get(line.key) ?? []
              const isExpanded = expandedKey === line.key
              const unitPrice = formatVndCompact(quickLineUnitPrice(menu, line))
              const summary = lineOptionSummary(menu, line)
              return (
                <article
                  key={line.key}
                  className={
                    isExpanded
                      ? 'admin-order-entry__line admin-order-entry__line--expanded'
                      : 'admin-order-entry__line admin-order-entry__line--collapsed'
                  }
                  aria-label={`Dòng ${line.name}`}
                >
                  {isExpanded ? (
                    <>
                      <header className="admin-order-entry__line-head">
                        <button
                          type="button"
                          className="admin-order-entry__line-title admin-order-entry__line-title--button"
                          aria-label={`Thu gọn tuỳ chọn ${line.name}`}
                          aria-expanded={true}
                          onClick={() => setExpandedKey(null)}
                        >
                          <strong>{line.name}</strong>
                          <span className="admin-order-entry__line-unit">{unitPrice}</span>
                        </button>
                        <button
                          type="button"
                          className="admin-order-entry__line-done"
                          aria-label={`Thu gọn ${line.name}`}
                          onClick={() => setExpandedKey(null)}
                        >
                          Xong
                        </button>
                        <button
                          type="button"
                          className="admin-order-entry__line-icon"
                          aria-label={`Xoá ${line.name}`}
                          onClick={() => removeLine(line.key)}
                        >
                          <Trash2 aria-hidden="true" />
                        </button>
                      </header>

                      {groups.map(({ group, choices }) => (
                        <fieldset key={group.id} className="admin-order-entry__group">
                          <legend>{group.name}</legend>
                          <div
                            className="admin-order-entry__chips"
                            role="group"
                            aria-label={`${group.name} của ${line.name}`}
                          >
                            {choices.map((choice) => {
                              const pressed = line.choiceIds.includes(choice.id)
                              return (
                                <button
                                  key={choice.id}
                                  type="button"
                                  className={
                                    pressed
                                      ? 'admin-order-entry__chip admin-order-entry__chip--on'
                                      : 'admin-order-entry__chip'
                                  }
                                  aria-pressed={pressed}
                                  onClick={() => onToggleChoice(line, group.id, choice.id)}
                                >
                                  {choice.name}
                                  {choice.price_delta !== 0 ? (
                                    <span className="admin-order-entry__chip-price">
                                      {' '}
                                      {choice.price_delta > 0 ? '+' : '−'}
                                      {formatVndCompact(Math.abs(choice.price_delta))}
                                    </span>
                                  ) : null}
                                </button>
                              )
                            })}
                          </div>
                        </fieldset>
                      ))}

                      {toppings.length > 0 ? (
                        <fieldset className="admin-order-entry__group">
                          <legend>Topping gợi ý</legend>
                          <div
                            className="admin-order-entry__chips"
                            role="group"
                            aria-label={`Topping của ${line.name}`}
                          >
                            {toppings.map((topping) => {
                              const pressed = line.toppings.some(
                                (item) => item.productId === topping.id,
                              )
                              return (
                                <button
                                  key={topping.id}
                                  type="button"
                                  className={
                                    pressed
                                      ? 'admin-order-entry__chip admin-order-entry__chip--on'
                                      : 'admin-order-entry__chip'
                                  }
                                  aria-pressed={pressed}
                                  onClick={() => onToggleTopping(line, topping)}
                                >
                                  {topping.name}
                                  <span className="admin-order-entry__chip-price">
                                    {' '}
                                    +{formatVndCompact(topping.base_price)}
                                  </span>
                                </button>
                              )
                            })}
                          </div>
                        </fieldset>
                      ) : null}

                      {errors.length > 0 ? (
                        <p className="admin-order-entry__line-error" role="alert">
                          {errors.join('. ')}
                        </p>
                      ) : null}

                      <div className="admin-order-entry__line-controls">
                        <div
                          className="admin-order-entry__qty"
                          role="group"
                          aria-label={`Số lượng ${line.name}`}
                        >
                          <button
                            type="button"
                            className="admin-order-entry__qty-btn"
                            aria-label={`Giảm ${line.name}`}
                            disabled={line.quantity <= 1}
                            onClick={() => setQuantity(line.key, line.quantity - 1)}
                          >
                            <Minus aria-hidden="true" />
                          </button>
                          <span className="admin-order-entry__qty-value" aria-live="polite">
                            {line.quantity}
                          </span>
                          <button
                            type="button"
                            className="admin-order-entry__qty-btn"
                            aria-label={`Tăng ${line.name}`}
                            disabled={line.quantity >= 99}
                            onClick={() => setQuantity(line.key, line.quantity + 1)}
                          >
                            <Plus aria-hidden="true" />
                          </button>
                        </div>
                        <label className="admin-order-entry__line-note">
                          <input
                            className="admin-input"
                            aria-label={`Ghi chú món ${line.name}`}
                            placeholder="Ghi chú…"
                            maxLength={200}
                            value={line.note}
                            onChange={(event) =>
                              updateLine(line.key, (current) => ({
                                ...current,
                                note: event.target.value,
                              }))
                            }
                          />
                        </label>
                      </div>

                      <footer className="admin-order-entry__line-foot">
                        <span className="admin-field__hint">Thành tiền</span>
                        <strong>{formatVnd(quickLineTotal(menu, line))}</strong>
                      </footer>
                    </>
                  ) : (
                    <>
                      <div className="admin-order-entry__line-row">
                        <button
                          type="button"
                          className="admin-order-entry__line-toggle"
                          aria-expanded={false}
                          aria-label={`Mở tuỳ chọn ${line.name}`}
                          onClick={() => setExpandedKey(line.key)}
                        >
                          <span className="admin-order-entry__line-main">
                            <span className="admin-order-entry__line-name">{line.name}</span>
                            {summary ? (
                              <span className="admin-order-entry__line-summary">{summary}</span>
                            ) : null}
                          </span>
                          <span className="admin-order-entry__line-unit">{unitPrice}</span>
                          <ChevronDown
                            className="admin-order-entry__line-chevron"
                            aria-hidden="true"
                          />
                        </button>
                        <div
                          className="admin-order-entry__qty admin-order-entry__qty--compact"
                          role="group"
                          aria-label={`Số lượng ${line.name}`}
                        >
                          <button
                            type="button"
                            className="admin-order-entry__qty-btn"
                            aria-label={`Giảm ${line.name}`}
                            disabled={line.quantity <= 1}
                            onClick={() => setQuantity(line.key, line.quantity - 1)}
                          >
                            <Minus aria-hidden="true" />
                          </button>
                          <span className="admin-order-entry__qty-value" aria-live="polite">
                            {line.quantity}
                          </span>
                          <button
                            type="button"
                            className="admin-order-entry__qty-btn"
                            aria-label={`Tăng ${line.name}`}
                            disabled={line.quantity >= 99}
                            onClick={() => setQuantity(line.key, line.quantity + 1)}
                          >
                            <Plus aria-hidden="true" />
                          </button>
                        </div>
                        <button
                          type="button"
                          className="admin-order-entry__line-icon"
                          aria-label={`Xoá ${line.name}`}
                          onClick={() => removeLine(line.key)}
                        >
                          <Trash2 aria-hidden="true" />
                        </button>
                      </div>
                      {errors.length > 0 ? (
                        <p className="admin-order-entry__line-error" role="alert">
                          {errors.join('. ')}
                        </p>
                      ) : null}
                    </>
                  )}
                </article>
              )
            })}
          </div>
        )}
      </div>

      <section className="admin-panel admin-order-entry__options" aria-label="Tuỳ chọn đơn">
        <div className="admin-order-entry__options-head">
          <h2 className="admin-panel__title">Tuỳ chọn</h2>
          <label className="admin-checkbox admin-order-entry__paid">
            <input
              type="checkbox"
              checked={paid}
              onChange={(event) => setPaid(event.target.checked)}
            />
            <span>Đã thu tiền</span>
          </label>
        </div>

        <div className="admin-order-entry__options-row">
          <label className="admin-field admin-order-entry__name-field">
            <span className="admin-field__label">Tên / bàn</span>
            <input
              className="admin-input"
              placeholder="Bàn 5…"
              maxLength={80}
              value={contactName}
              onChange={(event) => setContactName(event.target.value)}
            />
          </label>
          <div className="admin-field admin-order-entry__pay-field">
            <span className="admin-field__label">Thanh toán</span>
            <button
              type="button"
              className="admin-order-entry__pay-cycle"
              aria-label={`Hình thức thanh toán: ${PAYMENT_METHOD_LABELS[paymentMethod]}`}
              onClick={() => setPaymentMethod((current) => nextPaymentMethod(current))}
            >
              {PAYMENT_METHOD_LABELS[paymentMethod]}
            </button>
          </div>
        </div>

        <label className="admin-field">
          <span className="admin-field__label">Ghi chú đơn</span>
          <textarea
            ref={noteRef}
            className="admin-input admin-order-entry__note"
            rows={1}
            maxLength={300}
            placeholder="Ghi chú…"
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </label>

        <div
          className="admin-field admin-order-entry__adjustment"
          role="group"
          aria-labelledby="order-entry-adjustment-label"
        >
          <div className="admin-order-entry__adjustment-head">
            <span id="order-entry-adjustment-label" className="admin-field__label">
              Phụ thu / giảm giá
            </span>
            <button
              type="button"
              className="button button--secondary button--sm"
              disabled={adjustments.length >= MAX_ADJUSTMENTS}
              onClick={addAdjustmentRow}
            >
              + Thêm khoản
            </button>
          </div>
          {adjustments.length > 0 ? (
            <div className="admin-order-entry__adjustment-list">
              {adjustments.map((row, index) => (
                <div
                  key={row.key}
                  className="admin-order-entry__adjustment-row"
                  role="group"
                  aria-label={`Khoản phụ thu ${index + 1}`}
                >
                  <input
                    className="admin-input admin-order-entry__adj-amount"
                    aria-label={`Số tiền khoản ${index + 1}`}
                    inputMode="numeric"
                    placeholder="± VND"
                    value={row.amountText}
                    onChange={(event) =>
                      updateAdjustment(row.key, { amountText: event.target.value })
                    }
                  />
                  <input
                    className="admin-input admin-order-entry__adj-label"
                    aria-label={`Nhãn khoản ${index + 1}`}
                    placeholder="Nhãn…"
                    maxLength={80}
                    value={row.label}
                    onChange={(event) =>
                      updateAdjustment(row.key, { label: event.target.value })
                    }
                  />
                  <button
                    type="button"
                    className="icon-button admin-order-entry__adjustment-remove"
                    aria-label={`Xoá khoản ${index + 1}`}
                    onClick={() => removeAdjustment(row.key)}
                  >
                    <Trash2 aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          ) : null}
          {adjustmentError ? (
            <p className="admin-order-entry__line-error" role="alert">
              {adjustmentError}
            </p>
          ) : null}
        </div>
      </section>

      <section className="admin-panel admin-order-entry__summary" aria-label="Tổng đơn">
        <div className="admin-order-entry__summary-lines">
          <div className="admin-order-entry__summary-row">
            <span>Tạm tính</span>
            <span>{formatVnd(subtotal)}</span>
          </div>
          {parsedAdjustments.map((adjustment, index) => (
            <div
              key={`${adjustment.label}-${index}`}
              className="admin-order-entry__summary-row"
            >
              <span>{adjustment.label}</span>
              <span>
                {adjustment.amount > 0 ? '+' : '−'}
                {formatVnd(Math.abs(adjustment.amount))}
              </span>
            </div>
          ))}
        </div>
        <div
          className="admin-order-entry__summary-row admin-order-entry__summary-total"
          aria-live="polite"
        >
          <span>Tổng cộng</span>
          <strong>{formatVnd(total)}</strong>
        </div>

        {submitError ? (
          <p className="admin-error" role="alert">
            {submitError}
          </p>
        ) : null}

        <div className="admin-order-entry__actions">
          <button
            type="button"
            className="button button--primary admin-order-entry__save-primary"
            disabled={!canSave}
            onClick={() => void handleSave(true)}
          >
            {saving === 'complete' ? 'Đang lưu…' : 'Lưu & hoàn tất'}
          </button>
          <button
            type="button"
            className="button button--secondary admin-order-entry__save-secondary"
            disabled={!canSave}
            onClick={() => void handleSave(false)}
          >
            {saving === 'queue' ? 'Đang lưu…' : 'Lưu vào hàng đợi'}
          </button>
        </div>
      </section>

      <Modal
        open={quickModalOpen}
        title="Chọn món nhanh"
        description="Ghim món hay bán để bấm 1 chạm."
        confirmLabel={quickSaving ? 'Đang lưu…' : 'Lưu'}
        cancelLabel="Huỷ"
        onConfirm={() => void saveQuickSelection()}
        onCancel={() => {
          if (!quickSaving) setQuickModalOpen(false)
        }}
      >
        <div className="admin-order-entry__pick">
          <label className="admin-field">
            <span className="admin-field__label">Tìm món</span>
            <input
              className="admin-input"
              type="search"
              placeholder="Tìm món…"
              value={quickPickerQuery}
              onChange={(event) => setQuickPickerQuery(event.target.value)}
              autoComplete="off"
            />
          </label>
          {quickError ? (
            <p className="admin-order-entry__line-error" role="alert">
              {quickError}
            </p>
          ) : null}
          {pickerProducts.length === 0 ? (
            <p className="admin-order-entry__quick-hint">Không có món khớp.</p>
          ) : (
            <div className="admin-order-entry__pick-list">
              {pickerProducts.map((product) => (
                <label key={product.id} className="admin-order-entry__pick-item">
                  <input
                    type="checkbox"
                    checked={quickDraft.includes(product.id)}
                    disabled={quickSaving}
                    onChange={() => toggleQuickDraft(product.id)}
                  />
                  <span className="admin-order-entry__pick-name">{product.name}</span>
                  <span className="admin-order-entry__pick-price">
                    {formatVndCompact(product.base_price)}
                  </span>
                </label>
              ))}
            </div>
          )}
        </div>
      </Modal>
    </section>
  )
}
