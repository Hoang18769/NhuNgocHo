import { execSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

/**
 * Script sinh types TypeScript từ Supabase remote.
 * Nguyên tắc:
 * 1. Chỉ đọc từ process.env (được nạp qua node --env-file=.env.local).
 * 2. Không in hay log secret/token.
 * 3. Ghi ra file tạm trước, kiểm tra thành công và không rỗng mới đổi tên thành src/types/database.ts.
 * 4. Ghi UTF-8 không BOM.
 */

const projectRef = process.env.SUPABASE_PROJECT_REF
const accessToken = process.env.SUPABASE_ACCESS_TOKEN

if (!projectRef) {
  console.error('[gen:types] Thiếu SUPABASE_PROJECT_REF trong môi trường (.env.local).')
  process.exit(1)
}

if (!accessToken) {
  console.error('[gen:types] Thiếu SUPABASE_ACCESS_TOKEN trong môi trường (.env.local).')
  process.exit(1)
}

const targetPath = path.resolve('src/types/database.ts')
const tmpPath = path.resolve('src/types/database.ts.tmp')

try {
  console.log(`[gen:types] Đang sinh types từ dự án: ${projectRef}...`)
  
  // Chạy Supabase CLI để lấy types
  const output = execSync(
    `npx supabase gen types --lang=typescript --project-id ${projectRef}`,
    {
      encoding: 'utf-8',
      env: {
        ...process.env,
        SUPABASE_ACCESS_TOKEN: accessToken,
      },
      maxBuffer: 10 * 1024 * 1024,
    },
  )

  if (!output || !output.trim()) {
    throw new Error('Đầu ra của lệnh gen types rỗng!')
  }

  // Ghi file tạm bằng UTF-8 không BOM
  fs.writeFileSync(tmpPath, output, { encoding: 'utf8' })

  // Đổi tên file tạm thành file chính
  fs.renameSync(tmpPath, targetPath)

  console.log('[gen:types] Thành công: Đã cập nhật src/types/database.ts.')
  process.exit(0)
} catch (err) {
  // Dọn dẹp file tạm nếu có lỗi
  if (fs.existsSync(tmpPath)) {
    try {
      fs.unlinkSync(tmpPath)
    } catch {}
  }
  console.error('[gen:types] Thất bại khi sinh types:', err.message)
  process.exit(1)
}
