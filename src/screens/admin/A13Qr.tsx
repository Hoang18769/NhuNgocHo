import { useEffect, useState } from 'react'
import { friendlyDataError } from '@/lib/errors'
import { ScreenState } from '@/components/ScreenState'
import { AdminPageHeader } from '@/components/admin/AdminPageHeader'
import { supabase } from '@/lib/supabase'
import { formatDateTime } from '@/lib/datetime'
import type { Database } from '@/types/database'

type QrCode = Database['public']['Tables']['qr_codes']['Row']

async function fetchQrCodes(): Promise<QrCode[]> {
  const { data, error } = await supabase
    .from('qr_codes')
    .select('*')
    .order('created_at', { ascending: false })
  if (error) throw new Error(error.message)
  return data ?? []
}

function randomToken(): string {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

/** A-13 — QR (/admin/qr). Tạo token mới, vô hiệu hoá token cũ. */
export function A13Qr() {
  const [state, setState] = useState<'loading' | 'error' | 'empty' | 'success'>('loading')
  const [error, setError] = useState<string | null>(null)
  const [rows, setRows] = useState<QrCode[]>([])
  const [reloadKey, setReloadKey] = useState(0)
  const [actionError, setActionError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    fetchQrCodes()
      .then((data) => {
        if (cancelled) return
        setRows(data)
        setState(data.length === 0 ? 'empty' : 'success')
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
    setBusy(true)
    try {
      // Vô hiệu hoá mọi token "shop" cũ trước khi tạo token mới.
      const { error: disableError } = await supabase
        .from('qr_codes')
        .update({ is_active: false })
        .eq('purpose', 'shop')
      if (disableError) throw new Error(disableError.message)

      const { error: insertError } = await supabase.from('qr_codes').insert({
        purpose: 'shop',
        token: randomToken(),
        is_active: true,
      })
      if (insertError) throw new Error(insertError.message)
      setReloadKey((key) => key + 1)
    } catch (err) {
      setActionError(friendlyDataError(err))
    } finally {
      setBusy(false)
    }
  }

  const active = rows.find((row) => row.purpose === 'shop' && row.is_active)
  const shopUrl = active ? `${window.location.origin}/?qr=${active.token}` : null
  const qrImage = shopUrl
    ? `https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(shopUrl)}`
    : null

  return (
    <section className="admin-page" aria-labelledby="admin-page-title">
      <AdminPageHeader
        actions={
          <button
            type="button"
            className="button button--primary"
            disabled={busy}
            onClick={() => {
              if (
                !active ||
                window.confirm('Tạo token mới sẽ vô hiệu hoá mã đang dùng. Tiếp tục?')
              ) {
                void createToken()
              }
            }}
          >
            {active ? 'Đổi sang mã mới' : '+ Tạo mã QR'}
          </button>
        }
      >
        <span className="admin-field__hint">
          Khách quét mã để vào thẳng luồng đặt món tại quán. Tạo token mới sẽ vô hiệu hoá token
          cũ; nhớ in lại mã.
        </span>
      </AdminPageHeader>

        {actionError ? <p className="admin-error">{actionError}</p> : null}

        <ScreenState
          state={state}
          errorMessage={error ?? 'Không tải được mã QR.'}
          onRetry={() => setReloadKey((key) => key + 1)}
          emptyTitle="Chưa có mã QR"
          emptyDescription="Tạo mã đầu tiên để in dán tại quán."
          emptyAction={
            <button
              type="button"
              className="button button--primary"
              disabled={busy}
              onClick={() => void createToken()}
            >
              + Tạo mã QR
            </button>
          }
        >
          <div className="admin-toolbar">
            <button
              type="button"
              className="button button--primary"
              disabled={busy}
              onClick={() => {
                if (
                  !active ||
                  window.confirm('Tạo token mới sẽ vô hiệu hoá mã đang dùng. Tiếp tục?')
                ) {
                  void createToken()
                }
              }}
            >
              {active ? 'Đổi sang mã mới' : '+ Tạo mã QR'}
            </button>
          </div>

          {active && shopUrl && qrImage ? (
            <div className="admin-panel">
              <p className="admin-subheading">Mã đang dùng</p>
              <img src={qrImage} alt="Mã QR của quán" width={240} height={240} />
              <p className="admin-field__hint" style={{ wordBreak: 'break-all' }}>
                {shopUrl}
              </p>
              <a className="button button--secondary" href={qrImage} target="_blank" rel="noreferrer">
                Mở ảnh để in
              </a>
            </div>
          ) : null}

          <p className="admin-subheading">Lịch sử token</p>
          <div className="admin-list">
            {rows.map((row) => (
              <div className={row.is_active ? 'admin-row' : 'admin-row admin-row--muted'} key={row.id}>
                <div className="admin-row__main">
                  <span className="admin-row__title">{row.token.slice(0, 12)}…</span>
                  <span className="admin-row__meta">
                    {row.purpose} · tạo {formatDateTime(row.created_at)} ·{' '}
                    {row.is_active ? 'Đang dùng' : 'Đã vô hiệu'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </ScreenState>
    </section>
  )
}
