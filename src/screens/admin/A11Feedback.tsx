import { useEffect, useMemo, useState } from 'react'
import { friendlyDataError } from '@/lib/errors'
import { notifyError } from '@/lib/notify'
import { ScreenState } from '@/components/ScreenState'
import { AdminPageHeader } from '@/components/admin/AdminPageHeader'
import { handleTabListKeyDown } from '@/features/admin/useDialogKeyboard'
import { supabase } from '@/lib/supabase'
import { formatDateTime } from '@/lib/datetime'
import type { Database } from '@/types/database'

type Feedback = Database['public']['Tables']['feedback']['Row']
type Status = 'new' | 'read' | 'done'

const STATUS_LABELS: Record<Status, string> = {
  new: 'Mới',
  read: 'Đã đọc',
  done: 'Đã xử lý',
}

async function fetchFeedback(): Promise<Feedback[]> {
  const { data, error } = await supabase
    .from('feedback')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(300)
  if (error) throw new Error(error.message)
  return data ?? []
}

async function updateStatus(id: number, status: Status): Promise<void> {
  const { error } = await supabase.from('feedback').update({ status }).eq('id', id)
  if (error) throw new Error(error.message)
}

/** A-11 — Góp ý (/admin/feedback). */
export function A11Feedback() {
  const [state, setState] = useState<'loading' | 'error' | 'empty' | 'success'>('loading')
  const [error, setError] = useState<string | null>(null)
  const [rows, setRows] = useState<Feedback[]>([])
  const [filter, setFilter] = useState<'all' | Status>('all')
  const [reloadKey, setReloadKey] = useState(0)
  const [actionError, setActionError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    fetchFeedback()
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

  const filtered = useMemo(
    () => (filter === 'all' ? rows : rows.filter((row) => row.status === filter)),
    [rows, filter],
  )

  async function onChange(row: Feedback, status: Status) {
    setActionError(null)
    try {
      await updateStatus(row.id, status)
      setReloadKey((key) => key + 1)
    } catch (err) {
      { const msg = friendlyDataError(err); setActionError(msg); notifyError(msg) }
    }
  }

  return (
    <section className="admin-page" aria-labelledby="admin-page-title">
      <AdminPageHeader>
        <div
          className="admin-tabs"
          role="tablist"
          aria-label="Lọc góp ý"
          onKeyDown={handleTabListKeyDown}
        >
          {(['all', 'new', 'read', 'done'] as const).map((value) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={filter === value}
              tabIndex={filter === value ? 0 : -1}
              className={filter === value ? 'admin-tab active' : 'admin-tab'}
              onClick={() => setFilter(value)}
            >
              {value === 'all' ? 'Tất cả' : STATUS_LABELS[value]}
            </button>
          ))}
        </div>
      </AdminPageHeader>

        {actionError ? <p className="admin-error">{actionError}</p> : null}

        <ScreenState
          state={state}
          errorMessage={error ?? 'Không tải được góp ý.'}
          onRetry={() => setReloadKey((key) => key + 1)}
          emptyTitle="Chưa có góp ý"
          emptyDescription="Góp ý của khách sẽ hiện ở đây."
        >
          {filtered.length === 0 ? (
            <p className="admin-field__hint">Không có góp ý ở trạng thái này.</p>
          ) : (
            <div className="admin-list">
              {filtered.map((row) => (
                <div className="admin-panel" key={row.id}>
                  <div className="admin-toolbar">
                    <span className="admin-badge admin-badge--readonly">
                      {STATUS_LABELS[row.status as Status] ?? row.status}
                    </span>
                    <span className="admin-field__hint">{formatDateTime(row.created_at)}</span>
                    {row.rating ? <span className="admin-field__hint">★ {row.rating}/5</span> : null}
                    <span className="admin-toolbar__spacer" />
                    <button
                      type="button"
                      className="button button--secondary"
                      onClick={() => void onChange(row, 'read')}
                      disabled={row.status === 'read'}
                    >
                      Đã đọc
                    </button>
                    <button
                      type="button"
                      className="button button--primary"
                      onClick={() => void onChange(row, 'done')}
                      disabled={row.status === 'done'}
                    >
                      Đã xử lý
                    </button>
                  </div>
                  <p style={{ whiteSpace: 'pre-wrap' }}>{row.message}</p>
                  {row.contact ? (
                    <p className="admin-field__hint">Liên hệ: {row.contact}</p>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </ScreenState>
    </section>
  )
}
