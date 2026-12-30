import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * Đưa APK release đã ký vào `public/admin-app/` và sinh `latest.json` để app
 * Android tự kiểm tra cập nhật (OTA sideload — D-68).
 *
 * Cách dùng:
 *   node scripts/publish-admin-apk.mjs --notes "Sửa lỗi in hoá đơn"
 * (chạy `gradlew assembleRelease` trong android-app trước).
 */

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const metadataPath = resolve(
  root,
  'android-app/app/build/outputs/apk/release/output-metadata.json',
)
const apkSource = resolve(root, 'android-app/app/build/outputs/apk/release/app-release.apk')
const outDir = resolve(root, 'public/admin-app')
const apkTarget = resolve(outDir, 'nhungocho-admin.apk')
const manifestTarget = resolve(outDir, 'latest.json')

function argValue(name, fallback) {
  const index = process.argv.indexOf(name)
  if (index >= 0 && process.argv[index + 1]) return process.argv[index + 1]
  return fallback
}

if (!existsSync(metadataPath) || !existsSync(apkSource)) {
  console.error(
    'Chưa có APK release đã ký. Chạy trong android-app: .\\gradlew.bat assembleRelease',
  )
  process.exit(1)
}

const metadata = JSON.parse(readFileSync(metadataPath, 'utf8'))
const element = metadata.elements?.[0]
if (!element) {
  console.error('output-metadata.json thiếu thông tin phiên bản.')
  process.exit(1)
}
const versionCode = Number(element.versionCode)
const versionName = String(element.versionName ?? '')
if (!Number.isInteger(versionCode) || versionCode <= 0) {
  console.error('versionCode trong output-metadata.json không hợp lệ.')
  process.exit(1)
}

const bytes = readFileSync(apkSource)
const sha256 = createHash('sha256').update(bytes).digest('hex')
const notes = argValue('--notes', 'Cập nhật ứng dụng quản trị Như Ngọc Hồ.')

mkdirSync(outDir, { recursive: true })
copyFileSync(apkSource, apkTarget)
const manifest = {
  versionCode,
  versionName,
  apkUrl: '/admin-app/nhungocho-admin.apk',
  sha256,
  size: statSync(apkTarget).size,
  publishedAt: new Date().toISOString(),
  notes,
}
writeFileSync(manifestTarget, JSON.stringify(manifest, null, 2) + '\n', 'utf8')
console.log(
  `Đã publish APK ${versionName} (versionCode ${versionCode}, ${manifest.size} bytes, sha256 ${sha256.slice(0, 12)}…) → public/admin-app/`,
)
