import { useEffect, useState } from 'react'
import { friendlyDataError } from '@/lib/errors'
import { notifyError } from '@/lib/notify'
import { ScreenState } from '@/components/ScreenState'
import { AdminPageHeader } from '@/components/admin/AdminPageHeader'
import { supabase } from '@/lib/supabase'
import { formatDateTime } from '@/lib/datetime'
import type { Database } from '@/types/database'

type QrRow = Pick<
  Database['public']['Tables']['qr_codes']['Row'],
  'id' | 'purpose' | 'is_active' | 'created_at'
>

/** Danh sách mã; KHÔNG đọc token của mã đã thay (NFR-06). */
async function fetchQrCodes(): Promise<QrRow[]> {
  const { data, error } = await supabase
    .from('qr_codes')
    .select('id, purpose, is_active, created_at')
    .eq('purpose', 'shop')
    .order('created_at', { ascending: false })
  if (error) throw new Error(error.message)
  return data ?? []
}

/** Token của mã đang bật; không có thì null. */
async function fetchActiveToken(): Promise<string | null> {
  const { data, error } = await supabase
    .from('qr_codes')
    .select('token')
    .eq('purpose', 'shop')
    .eq('is_active', true)
    .maybeSingle()
  if (error) throw new Error(error.message)
  return data?.token ?? null
}

/**
 * A-13 — QR (/admin/qr).
 *
 * Mô hình đã chốt 2026-12-07: QR cố định, quán tạo – in – dán. Không token phiên,
 * không tự hết hạn. Bấm "Đổi sang mã mới" thì mã cũ KHÔNG quét được nữa ngay lập
 * tức. Token sinh ở server (RPC) để client không tự đặt được.
 */
export function A13Qr() {
  const [state, setState] = useState<'loading' | 'error' | 'empty' | 'success'>('loading')
  const [error, setError] = useState<string | null>(null)
  const [rows, setRows] = useState<QrRow[]>([])
  const [activeToken, setActiveToken] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [actionError, setActionError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [qrImageState, setQrImageState] = useState<'loading' | 'loaded' | 'error'>('loading')

  useEffect(() => {
    let cancelled = false
    Promise.all([fetchQrCodes(), fetchActiveToken()])
      .then(([list, token]) => {
        if (cancelled) return
        setRows(list)
        setActiveToken(token)
        setState(list.length === 0 ? 'empty' : 'success')
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setState('error')
        setError(friendlyDataError(err))
      })
    return () => {
      cancelled = true
    }
  }, [reloadKey])

  async function createToken() {
    setActionError(null)
    setQrImageState('loading')
    setBusy(true)
    try {
      // Server tắt mã cũ và tạo mã mới trong MỘT transaction.
      const { error: rpcError } = await supabase.rpc('admin_create_shop_qr')
      if (rpcError) throw new Error(rpcError.message)
      setReloadKey((key) => key + 1)
    } catch (err) {
      { const msg = friendlyDataError(err); setActionError(msg); notifyError(msg) }
    } finally {
      setBusy(false)
    }
  }

  const shopUrl = activeToken ? `${window.location.origin}/?qr=${activeToken}` : null
  const qrImage = shopUrl
    ? `https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(shopUrl)}`
    : null

  const rotateButton = (
    <button
      type="button"
      className="button button--primary"
      disabled={busy}
      onClick={() => {
        if (
          !activeToken ||
          window.confirm('Mã mới sẽ thay mã đang dùng: mã cũ không quét được nữa. Tiếp tục?')
        ) {
          void createToken()
        }
      }}
    >
      {activeToken ? 'Đổi sang mã mới' : '+ Tạo mã QR'}
    </button>
  )

  return (
    <section className="admin-page" aria-labelledby="admin-page-title">
      <AdminPageHeader actions={rotateButton}>
        <span className="admin-field__hint">
          Khách quét mã để vào đặt món tại quán. Mã không tự hết hạn; đổi mã thì mã cũ mất hiệu
          lực ngay, nhớ in lại.
        </span>
      </AdminPageHeader>

      {actionError ? <p className="admin-error">{actionError}</p> : null}

      <ScreenState
        state={state}
        errorMessage={error ?? 'Không tải được mã QR.'}
        onRetry={() => setReloadKey((key) => key + 1)}
        emptyTitle="Chưa có mã QR"
        emptyDescription="Tạo mã đầu tiên để in dán tại quán."
        emptyAction={rotateButton}
      >
        {activeToken && shopUrl && qrImage ? (
          <div className="admin-panel">
            <p className="admin-subheading">Mã đang dùng</p>
            <div className="admin-qr-preview" aria-live="polite">
              {qrImageState === 'loading' ? <p role="status">Đang tải mã QR…</p> : null}
              {qrImageState === 'error' ? (
                <p className="admin-error" role="alert">Không tải được ảnh QR. Bạn vẫn có thể mở liên kết để thử lại.</p>
              ) : null}
              <img
                src={qrImage}
                alt="Mã QR của quán"
                width={240}
                height={240}
                hidden={qrImageState === 'error'}
                onLoad={() => setQrImageState('loaded')}
                onError={() => setQrImageState('error')}
              />
            </div>
            <p className="admin-field__hint" style={{ wordBreak: 'break-all' }}>
              {shopUrl}
            </p>
            <a className="button button--secondary" href={qrImage} target="_blank" rel="noreferrer">
              Mở ảnh để in
            </a>
          </div>
        ) : (
          <div className="admin-toolbar">{rotateButton}</div>
        )}

        <p className="admin-subheading">Lịch sử mã</p>
        <div className="admin-list">
          {rows.map((row) => (
            <div
              className={row.is_active ? 'admin-row' : 'admin-row admin-row--muted'}
              key={row.id}
            >
              <div className="admin-row__main">
                <span className="admin-row__title">
                  Mã #{row.id} {row.is_active ? '· đang dùng' : '· đã thay'}
                </span>
                <span className="admin-row__meta">tạo {formatDateTime(row.created_at)}</span>
              </div>
            </div>
          ))}
        </div>
      </ScreenState>
    </section>
  )
}
