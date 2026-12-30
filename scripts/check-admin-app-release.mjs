import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const apkName = 'nhungocho-admin.apk'
const dirs = ['public/admin-app', 'dist/admin-app']

function fail(message) {
  console.error(`[release APK] ${message}`)
  process.exit(1)
}

function sha256(file) {
  return createHash('sha256').update(readFileSync(file)).digest('hex')
}

const publicManifestPath = resolve(root, 'public/admin-app/latest.json')
if (!existsSync(publicManifestPath)) fail('Thiếu public/admin-app/latest.json.')
let manifest
try {
  manifest = JSON.parse(readFileSync(publicManifestPath, 'utf8'))
} catch (error) {
  fail(`latest.json không phải JSON hợp lệ: ${error.message}`)
}
if (!Number.isInteger(manifest.versionCode) || manifest.versionCode < 1) {
  fail('latest.json thiếu versionCode hợp lệ.')
}
if (!/^[0-9a-f]{64}$/i.test(manifest.sha256 ?? '')) {
  fail('latest.json thiếu sha256 64 ký tự hex.')
}

for (const dir of dirs) {
  const apkPath = resolve(root, dir, apkName)
  const manifestPath = resolve(root, dir, 'latest.json')
  if (!existsSync(apkPath)) {
    fail(`Thiếu ${dir}/${apkName} — build/deploy sẽ không có APK (server trả HTML fallback thay vì APK). Chạy: npm run publish:apk`)
  }
  if (!existsSync(manifestPath)) {
    fail(`Thiếu ${dir}/latest.json.`)
  }
  const apkSize = readFileSync(apkPath).length
  const apkHash = sha256(apkPath)
  const deployedManifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  if (apkSize !== manifest.size || deployedManifest.size !== manifest.size) {
    fail(`Kích thước APK trong ${dir} lệch latest.json (${apkSize} / ${deployedManifest.size} ≠ ${manifest.size}).`)
  }
  if (apkHash !== manifest.sha256 || deployedManifest.sha256 !== manifest.sha256) {
    fail(`SHA-256 APK trong ${dir} lệch latest.json. Chạy lại npm run publish:apk.`)
  }
}

console.log(
  `[release APK] OK ${apkName} ${manifest.versionName ?? ''} (versionCode ${manifest.versionCode}, ${manifest.size} bytes) khớp latest.json trong public/ + dist/`,
)
