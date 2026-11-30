import { execSync } from 'node:child_process'

/**
 * Script quét bí mật trên staged git diff trước khi commit.
 * Nguyên tắc:
 * 1. Chỉ quét git diff --staged.
 * 2. Loại chính file script khỏi phạm vi quét.
 * 3. Chỉ in tên file, số dòng, loại mẫu. TUYỆT ĐỐI không in giá trị secret.
 * 4. Không báo nhầm các placeholder trong tài liệu mẫu (như <password>, <mật-khẩu>).
 */

const PATTERNS = [
  {
    type: 'Supabase secret key (sb_secret_...) [Mục 1.1]',
    regex: /sb_secret_[a-zA-Z0-9_-]{20,}/,
  },
  {
    type: 'JWT token 3 đoạn [Mục 1.1]',
    regex: /ey[A-Za-z0-9_-]{15,}\.ey[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}/,
  },
  {
    type: 'Private key header [Mục 1.1]',
    regex: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
  },
  {
    type: 'Chuỗi kết nối DB có mật khẩu thật [Mục 1.1]',
    test: (line) => {
      const match = line.match(/postgres(?:ql)?:\/\/[^:]+:([^@\s]+)@/i)
      if (!match || !match[1]) return false
      const pass = match[1]
      // Bỏ qua các placeholder phổ biến trong .env.example
      if (pass.startsWith('<') && pass.endsWith('>')) return false
      if (/^(password|m[aậ]t-kh[aẩ]u|placeholder|xxx|\$\{.*\})$/i.test(pass)) return false
      return true
    },
  },
]

function runCheck() {
  let diff = ''
  try {
    diff = execSync('git diff --staged', { encoding: 'utf-8' })
  } catch (err) {
    console.error('Không thể chạy git diff --staged:', err.message)
    process.exit(1)
  }

  if (!diff || !diff.trim()) {
    console.log('[check:secrets] Không có thay đổi nào trong stage.')
    process.exit(0)
  }

  const lines = diff.split('\n')
  let currentFile = ''
  let currentLine = 0
  let foundSecretsCount = 0

  for (const line of lines) {
    if (line.startsWith('+++ b/')) {
      currentFile = line.slice(6).trim()
      currentLine = 0
      continue
    }

    if (line.startsWith('@@ ')) {
      // Ví dụ: @@ -1,4 +1,6 @@
      const match = line.match(/\+([0-9]+)/)
      if (match && match[1]) {
        currentLine = parseInt(match[1], 10) - 1
      }
      continue
    }

    if (!line.startsWith('+') || line.startsWith('+++')) {
      if (!line.startsWith('-')) {
        currentLine++
      }
      continue
    }

    currentLine++
    // Bỏ qua dòng thêm mới nếu là file chính script này
    if (currentFile === 'scripts/check-secrets.mjs') {
      continue
    }

    const addedContent = line.slice(1)

    for (const p of PATTERNS) {
      let isMatch = false
      if (p.regex && p.regex.test(addedContent)) {
        isMatch = true
      } else if (p.test && p.test(addedContent)) {
        isMatch = true
      }

      if (isMatch) {
        foundSecretsCount++
        console.error(
          `[PHÁT HIỆN BÍ MẬT] File: ${currentFile}, Dòng xấp xỉ: ${currentLine}, Loại: ${p.type}`,
        )
      }
    }
  }

  if (foundSecretsCount > 0) {
    console.error(
      `\n[LỖI] Đã phát hiện ${foundSecretsCount} nguy cơ lộ secret trong git stage! Vui lòng loại bỏ trước khi commit.`,
    )
    process.exit(1)
  }

  console.log('[check:secrets] Hợp lệ: Không phát hiện secret nào trong staged diff.')
  process.exit(0)
}

runCheck()
