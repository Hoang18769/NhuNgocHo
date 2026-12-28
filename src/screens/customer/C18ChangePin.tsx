import { useEffect, useState, type FormEvent } from 'react'
import { Eye, EyeOff, Loader2, LockKeyhole, LogOut, ShieldCheck } from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { CHANGE_PIN_PATH } from '@/app/pinGate'
import { changeCustomerPin, getCurrentCustomer, signOutCustomer } from '@/data/customerAuth'
import { friendlyDataError } from '@/lib/errors'
import { notifyError, notifySuccess } from '@/lib/notify'
import { CustomerPage, CustomerPanel } from './CustomerScreenUI'

const PIN_MESSAGES: Record<string, string> = {
  PIN_INVALID: 'Mã PIN cần đúng 6 chữ số.',
  PIN_UNCHANGED: 'Mã PIN mới trùng mã PIN cũ.',
  CURRENT_PIN_REQUIRED: 'Vui lòng nhập mã PIN hiện tại.',
  LOGIN_REQUIRED: 'Phiên đăng nhập đã hết. Bạn đăng nhập lại nhé.',
}

type ChangePinLocationState = { returnTo?: string } | null

function safeReturnTo(locationState: ChangePinLocationState, search: string): string {
  const fromState = locationState && typeof locationState.returnTo === 'string' ? locationState.returnTo : null
  const fromQuery = new URLSearchParams(search).get('returnTo')
  const candidate = fromState ?? fromQuery
  if (!candidate || !candidate.startsWith('/') || candidate.startsWith('//')) return '/account'
  if (candidate === CHANGE_PIN_PATH || candidate.startsWith(`${CHANGE_PIN_PATH}?`)) return '/account'
  return candidate
}

/**
 * C-18 — Đổi mã PIN (BR-48, Q-36 A). Khi quán đặt lại PIN, khách bị buộc vào màn
 * này và bị khoá các màn khách khác (guard ở CustomerLayout) tới khi đổi PIN xong.
 * Khách tự vào `/change-pin` từ C-09/C-15 cũng dùng chung màn này.
 */
export function C18ChangePin() {
  const location = useLocation()
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [forced, setForced] = useState(false)
  const [showPin, setShowPin] = useState(false)
  const [currentPin, setCurrentPin] = useState('')
  const [newPin, setNewPin] = useState('')
  const [confirmPin, setConfirmPin] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const returnTo = safeReturnTo(location.state as ChangePinLocationState, location.search)

  useEffect(() => {
    let cancelled = false
    getCurrentCustomer()
      .then((customer) => {
        if (cancelled) return
        if (!customer) {
          navigate(`/login?returnTo=${encodeURIComponent(CHANGE_PIN_PATH)}`, { replace: true })
          return
        }
        setForced(Boolean(customer.must_change_pin))
        setLoading(false)
      })
      .catch(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [navigate])

  function pinValue(raw: string): string {
    return raw.replace(/\D/g, '').slice(0, 6)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    if (!/^\d{6}$/.test(currentPin)) {
      setError(PIN_MESSAGES.CURRENT_PIN_REQUIRED ?? 'Vui lòng nhập mã PIN hiện tại.')
      return
    }
    if (!/^\d{6}$/.test(newPin)) {
      setError(PIN_MESSAGES.PIN_INVALID ?? 'Mã PIN cần đúng 6 chữ số.')
      return
    }
    if (newPin !== confirmPin) {
      setError('Hai mã PIN mới chưa trùng khớp.')
      return
    }
    if (newPin === currentPin) {
      setError(PIN_MESSAGES.PIN_UNCHANGED ?? 'Mã PIN mới trùng mã PIN cũ.')
      return
    }

    setBusy(true)
    try {
      const me = await getCurrentCustomer()
      if (!me) throw new Error('LOGIN_REQUIRED')
      await changeCustomerPin(currentPin, newPin)
      notifySuccess('Đã đổi mã PIN. Bạn có thể tiếp tục đặt món.')
      navigate(returnTo, { replace: true })
    } catch (err) {
      const raw = err instanceof Error ? err.message : ''
      const msg = PIN_MESSAGES[raw] ?? friendlyDataError(err)
      setError(msg)
      notifyError(msg)
    } finally {
      setBusy(false)
    }
  }

  async function signOut() {
    setBusy(true)
    setError(null)
    try {
      await signOutCustomer()
      navigate('/login', { replace: true })
    } catch (err) {
      const msg = friendlyDataError(err)
      setError(msg)
      notifyError(msg)
    } finally {
      setBusy(false)
    }
  }

  if (loading) {
    return (
      <CustomerPage title="Đổi mã PIN" description="Đổi mã PIN dùng để đăng nhập.">
        <CustomerPanel title="Đang tải">
          <div className="customer-empty-state">
            <Loader2 aria-hidden="true" className="spin" />
            <strong>Đang kiểm tra tài khoản…</strong>
          </div>
        </CustomerPanel>
      </CustomerPage>
    )
  }

  return (
    <CustomerPage title="Đổi mã PIN" description="Đổi mã PIN dùng để đăng nhập.">
      <div className="customer-auth-layout">
        <section className="customer-auth-card" aria-labelledby="change-pin-title">
          <div className="customer-auth-card__intro">
            <span className="customer-auth-card__mark" aria-hidden="true">
              <ShieldCheck />
            </span>
            <div>
              <h2 id="change-pin-title">{forced ? 'Đổi mã PIN để tiếp tục' : 'Đổi mã PIN'}</h2>
              <p>
                {forced
                  ? 'Quán đã đặt lại mã PIN cho bạn. Hãy đổi sang mã PIN mới trước khi tiếp tục đặt món.'
                  : 'Nhập mã PIN hiện tại và mã PIN mới gồm 6 chữ số.'}
              </p>
            </div>
          </div>
          {forced ? (
            <p className="customer-form-message" role="status">
              Vì lý do bảo mật, bạn cần đổi mã PIN tạm trước khi dùng tiếp các trang khác.
            </p>
          ) : null}
          <form className="customer-form" onSubmit={submit} noValidate>
            <label className="customer-field">
              <span>Mã PIN hiện tại</span>
              <span className="customer-input-wrap">
                <LockKeyhole aria-hidden="true" />
                <input
                  type={showPin ? 'text' : 'password'}
                  inputMode="numeric"
                  autoComplete="current-password"
                  maxLength={6}
                  value={currentPin}
                  onChange={(event) => setCurrentPin(pinValue(event.target.value))}
                  placeholder="••••••"
                />
              </span>
            </label>
            <label className="customer-field">
              <span>Mã PIN mới</span>
              <span className="customer-input-wrap">
                <LockKeyhole aria-hidden="true" />
                <input
                  type={showPin ? 'text' : 'password'}
                  inputMode="numeric"
                  autoComplete="new-password"
                  maxLength={6}
                  value={newPin}
                  onChange={(event) => setNewPin(pinValue(event.target.value))}
                  placeholder="••••••"
                />
                <button
                  className="customer-input-action"
                  type="button"
                  aria-label={showPin ? 'Ẩn mã PIN' : 'Hiện mã PIN'}
                  onClick={() => setShowPin((value) => !value)}
                >
                  {showPin ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
                </button>
              </span>
            </label>
            <label className="customer-field">
              <span>Nhập lại mã PIN mới</span>
              <span className="customer-input-wrap">
                <LockKeyhole aria-hidden="true" />
                <input
                  type={showPin ? 'text' : 'password'}
                  inputMode="numeric"
                  autoComplete="new-password"
                  maxLength={6}
                  value={confirmPin}
                  onChange={(event) => setConfirmPin(pinValue(event.target.value))}
                  placeholder="••••••"
                />
              </span>
            </label>
            {error ? (
              <p className="customer-form-message" role="alert">
                {error}
              </p>
            ) : null}
            <button type="submit" className="button button--primary button--block" disabled={busy}>
              {busy ? 'Đang đổi…' : 'Đổi mã PIN'}
            </button>
          </form>
          <div className="customer-actions">
            <button
              type="button"
              className="button button--secondary"
              disabled={busy}
              onClick={() => void signOut()}
            >
              <LogOut aria-hidden="true" /> Đăng xuất
            </button>
            {error === PIN_MESSAGES.LOGIN_REQUIRED ? (
              <Link to={`/login?returnTo=${encodeURIComponent(CHANGE_PIN_PATH)}`} className="customer-text-link">
                Đăng nhập lại
              </Link>
            ) : null}
          </div>
        </section>
        <aside className="customer-auth-aside">
          <p className="customer-feature-page__eyebrow">Vì sao cần đổi PIN?</p>
          <h2>Bảo vệ tài khoản của bạn.</h2>
          <ul>
            <li>Mã PIN tạm chỉ dùng một lần</li>
            <li>Chọn mã PIN mới 6 số khó đoán</li>
            <li>Đổi xong bạn tiếp tục đặt món ngay</li>
          </ul>
        </aside>
      </div>
    </CustomerPage>
  )
}
