import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getCurrentAdmin, signInAdmin } from '@/data/auth'

/** Email đã dùng lần trước, để điền sẵn khi quay lại. Không lưu mật khẩu. */
const REMEMBER_KEY = 'nhungocho.adminEmail'

function readRememberedEmail(): string {
  try {
    return localStorage.getItem(REMEMBER_KEY) ?? ''
  } catch {
    return ''
  }
}

/**
 * A-01 — Đăng nhập quán (/admin/login). Email + mật khẩu; chỉ tài khoản trong `admins`.
 * Q-38 B: admin đã đăng nhập mở `/admin/login` thì tự chuyển về `/admin`.
 */
export function A01Login() {
  const navigate = useNavigate()
  const [checking, setChecking] = useState(true)
  const [email, setEmail] = useState(readRememberedEmail)
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(() => readRememberedEmail() !== '')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    let cancelled = false
    getCurrentAdmin()
      .then((admin) => {
        if (cancelled) return
        if (admin) {
          navigate('/admin', { replace: true })
          return
        }
        setChecking(false)
      })
      .catch(() => {
        // Không kiểm được phiên (mạng lỗi…): hiện form để admin đăng nhập lại.
        if (!cancelled) setChecking(false)
      })
    return () => {
      cancelled = true
    }
  }, [navigate])

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      await signInAdmin(email.trim(), password)
      try {
        if (remember) localStorage.setItem(REMEMBER_KEY, email.trim())
        else localStorage.removeItem(REMEMBER_KEY)
      } catch {
        // Trình duyệt chặn localStorage: bỏ qua, phiên đăng nhập vẫn dùng bình thường.
      }
      navigate('/admin', { replace: true })
    } catch (err) {
      // signInAdmin đã trả câu chung, không lộ lý do (sai mật khẩu hay không phải admin).
      setError(err instanceof Error ? err.message : 'Đăng nhập thất bại.')
    } finally {
      setSubmitting(false)
    }
  }

  if (checking) {
    return (
      <form className="admin-login" aria-busy="true" aria-labelledby="admin-login-title">
        <h1 className="admin-login__title" id="admin-login-title">
          Đăng nhập quán
        </h1>
        <p className="admin-field__hint" role="status">
          Đang kiểm tra phiên đăng nhập…
        </p>
      </form>
    )
  }

  return (
    <form className="admin-login" onSubmit={onSubmit} aria-labelledby="admin-login-title">
      <h1 className="admin-login__title" id="admin-login-title">
        Đăng nhập quán
      </h1>

      <div className="admin-field">
        <label className="admin-field__label" htmlFor="admin-email">
          Email
        </label>
        <input
          id="admin-email"
          className="admin-input"
          type="email"
          autoComplete="username"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
      </div>

      <div className="admin-field">
        <label className="admin-field__label" htmlFor="admin-password">
          Mật khẩu
        </label>
        <input
          id="admin-password"
          className="admin-input"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
      </div>

      <label className="admin-checkbox">
        <input
          type="checkbox"
          checked={remember}
          onChange={(event) => setRemember(event.target.checked)}
        />
        Ghi nhớ email đăng nhập
      </label>
      <p className="admin-field__hint">
        Phiên đăng nhập được giữ trên thiết bị này cho đến khi bạn bấm Đăng xuất.
      </p>

      {error ? <p className="admin-error">{error}</p> : null}

      <button type="submit" className="button button--primary button--block" disabled={submitting}>
        {submitting ? 'Đang đăng nhập…' : 'Đăng nhập'}
      </button>
    </form>
  )
}
