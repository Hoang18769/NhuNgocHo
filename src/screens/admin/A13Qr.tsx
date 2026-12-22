import { useEffect, useState } from 'react'
import { friendlyDataError } from '@/lib/errors'
import { notifyError } from '@/lib/notify'
import { ScreenState } from '@/components/ScreenState'
import { AdminPageHeader } from '@/components/admin/AdminPageHeader'
import { formatDateTime } from '@/lib/datetime'
import {
  fetchActiveShopQrToken,
  fetchQrKeyHistory,
  rotateShopQr,
} from '@/data/qr'
import type { QrKeyHistoryRow } from '@/data/qr'

/**
 * A-13 — QR (/admin/qr).
 *
 * Mô hình đã chốt (D-28, D-50): QR cố định, quán tạo – in – dán. Không token
 * phiên, không tự hết hạn. Bấm "Đổi sang mã mới" thì token cũ bị xoá ngay và
 * không quét được nữa; lịch sử chỉ lưu thời điểm + người đổi, không lưu khoá cũ.
 */
export function A13Qr() {
  const [state, setState] = useState<'loading' | 'error' | 'empty' | 'success'>('loading')
  const [error, setError] = useState<string | null>(null)
  const [history, setHistory] = useState<QrKeyHistoryRow[]>([])
  const [activeToken, setActiveToken] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [actionError, setActionError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [qrImageState, setQrImageState] = useState<'loading' | 'loaded' | 'error'>('loading')

  useEffect(() => {
    let cancelled = false
    Promise.all([fetchActiveShopQrToken(), fetchQrKeyHistory()])
      .then(([token, rows]) => {
        if (cancelled) return
        setActiveToken(token)
        setHistory(rows)
        setState(token ? 'success' : 'empty')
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
      // Server xoá token cũ, tạo mã mới và ghi lịch sử trong MỘT transaction.
      await rotateShopQr()
      setReloadKey((key) => key + 1)
    } catch (err) {
      const msg = friendlyDataError(err)
      setActionError(msg)
      notifyError(msg)
    } finally {
      setBusy(false)
    }
  }

  const shopUrl = activeToken ? `${window.location.origin}/?qr=${activeToken}` : null
  const qrImage = shopUrl
    ? `https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(shopUrl)}`
    : null

  /** Tải ảnh QR về máy; ảnh từ miền khác nên phải fetch blob thay vì thuộc tính download. */
  async function downloadQrImage() {
    if (!qrImage) return
    setDownloading(true)
    try {
      const response = await fetch(qrImage)
      if (!response.ok) throw new Error('QR_DOWNLOAD_FAILED')
      const blob = await response.blob()
      const objectUrl = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = objectUrl
      link.download = 'qr-nhung-ngoc-ho.png'
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(objectUrl)
    } catch {
      window.open(qrImage, '_blank', 'noopener,noreferrer')
      notifyError('Không tải được ảnh QR, đã mở ảnh trong tab mới.')
    } finally {
      setDownloading(false)
    }
  }

  const rotateButton = (
    <button
      type="button"
      className="button button--primary"
      disabled={busy}
      onClick={() => {
        if (
          !activeToken ||
          window.confirm('Mã mới sẽ thay mã đang dùng: mã cũ bị xoá và không quét được nữa. Tiếp tục?')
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
          Khách quét mã để vào đặt món tại quán. Mã không tự hết hạn; đổi mã thì mã cũ bị xoá
          ngay, nhớ in lại.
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
                <p className="admin-error" role="alert">
                  Không tải được ảnh QR. Bạn vẫn có thể mở liên kết để thử lại.
                </p>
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
            <div className="admin-toolbar" style={{ flexWrap: 'wrap', overflowX: 'visible' }}>
              <button
                type="button"
                className="button button--secondary"
                disabled={downloading}
                onClick={() => void downloadQrImage()}
              >
                {downloading ? 'Đang tải…' : 'Tải ảnh QR'}
              </button>
              <a className="button button--secondary" href={qrImage} target="_blank" rel="noreferrer">
                Mở ảnh để in
              </a>
            </div>
          </div>
        ) : (
          <div className="admin-toolbar">{rotateButton}</div>
        )}

        <p className="admin-subheading">Lịch sử đổi khoá</p>
        {history.length === 0 ? (
          <p className="admin-field__hint">Chưa có lần đổi khoá nào.</p>
        ) : (
          <div className="admin-list">
            {history.map((row) => (
              <div className="admin-row" key={row.id}>
                <div className="admin-row__main">
                  <span className="admin-row__title">
                    {row.action === 'create' ? 'Tạo mã' : 'Đổi khoá'}
                  </span>
                  <span className="admin-row__meta">
                    {formatDateTime(row.changed_at)} · {row.changed_by_name}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </ScreenState>
    </section>
  )
}
