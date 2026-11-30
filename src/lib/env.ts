/**
 * Đọc biến môi trường và chặn cấu hình sai ngay khi khởi động.
 * Quy tắc: KHÔNG bao giờ để secret key trong bundle client (checklist mục 8).
 */

type Env = {
  supabaseUrl: string
  /** Khoá công khai: `sb_publishable_...` (mới) hoặc anon key JWT (cũ). */
  supabaseKey: string
}

function read(name: string): string | undefined {
  const value = import.meta.env[name as keyof ImportMetaEnv] as string | undefined
  const trimmed = value?.trim()
  return trimmed ? trimmed : undefined
}

function required(name: string, hint: string): string {
  const value = read(name)
  if (!value) {
    throw new Error(`Thiếu biến môi trường ${name}. ${hint}`)
  }
  return value
}

/** Đọc payload JWT mà không cần verify (chỉ để phát hiện dùng nhầm khoá). */
function readJwtRole(token: string): string | null {
  const parts = token.split('.')
  const payload = parts[1]
  if (parts.length !== 3 || payload === undefined) return null
  try {
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/')
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=')
    const json = JSON.parse(atob(padded)) as { role?: unknown }
    return typeof json.role === 'string' ? json.role : null
  } catch {
    return null
  }
}

const supabaseUrl = required(
  'VITE_SUPABASE_URL',
  'Sao chép .env.example thành .env.local rồi điền URL dự án Supabase.',
)

try {
  const parsed = new URL(supabaseUrl)
  if (parsed.protocol !== 'https:') {
    throw new Error('giao thức phải là https')
  }
} catch {
  throw new Error(`VITE_SUPABASE_URL không hợp lệ: "${supabaseUrl}".`)
}

const supabaseKey =
  read('VITE_SUPABASE_PUBLISHABLE_KEY') ??
  required(
    'VITE_SUPABASE_ANON_KEY',
    'Điền VITE_SUPABASE_PUBLISHABLE_KEY (khuyến nghị) hoặc VITE_SUPABASE_ANON_KEY.',
  )

// Chặn dùng nhầm khoá bí mật ở client. Hai dạng cần chặn:
// - khoá mới: sb_secret_...
// - khoá cũ: JWT có claim role = service_role
if (supabaseKey.startsWith('sb_secret_') || readJwtRole(supabaseKey) === 'service_role') {
  throw new Error(
    'Khoá đang dùng là secret/service_role. Dừng lại: khoá này chỉ được dùng ở server, không bao giờ ở client.',
  )
}

export const env: Env = {
  supabaseUrl: supabaseUrl.replace(/\/+$/, ''),
  supabaseKey,
}
