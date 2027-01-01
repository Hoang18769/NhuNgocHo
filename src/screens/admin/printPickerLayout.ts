import type { PrintAppKey } from '@/lib/printSettings'

export type PrintPickerPlacement = {
  apps: { key: PrintAppKey; left: number; top: number }[]
  chat: { left: number; top: number }
  cancel: { left: number; top: number }
}

const RADIUS = 96
const APP_HALF = 34
const CANCEL_HALF = 28
const PADDING = 6

const APP_ANGLES: readonly { key: PrintAppKey; angleDeg: number }[] = [
  { key: 'aiyin', angleDeg: -150 },
  { key: 'flashlabel', angleDeg: -90 },
  { key: 'hereprint', angleDeg: -30 },
]
const CHAT_ANGLE = 30
const CANCEL_ANGLE = 90

function point(cx: number, cy: number, angleDeg: number) {
  const radians = (angleDeg * Math.PI) / 180
  return {
    left: Math.round(cx + Math.cos(radians) * RADIUS),
    top: Math.round(cy + Math.sin(radians) * RADIUS),
  }
}

function clamp(value: number, min: number, max: number): number {
  if (max < min) return (min + max) / 2
  return Math.min(Math.max(value, min), max)
}

/**
 * Tính tọa độ (viewport) cho 3 nút app in xòe vòng cung phía trên điểm nhấn,
 * nút Nhắn khách bên phải và nút X đỏ phía dưới; kẹp cụm nút trong màn hình
 * để không bị cắt ở mép.
 */
export function computePrintPickerPlacement(
  originX: number,
  originY: number,
  viewportWidth: number,
  viewportHeight: number,
): PrintPickerPlacement {
  const sideExtent =
    RADIUS *
      Math.max(
        ...APP_ANGLES.map(({ angleDeg }) => Math.abs(Math.cos((angleDeg * Math.PI) / 180))),
        Math.abs(Math.cos((CHAT_ANGLE * Math.PI) / 180)),
      ) +
    APP_HALF +
    PADDING
  const topExtent = RADIUS + APP_HALF + PADDING
  const bottomExtent = RADIUS + CANCEL_HALF + PADDING

  const cx =
    viewportWidth < sideExtent * 2
      ? viewportWidth / 2
      : clamp(originX, sideExtent, viewportWidth - sideExtent)
  const cy =
    viewportHeight < topExtent + bottomExtent
      ? viewportHeight / 2
      : clamp(originY, topExtent, viewportHeight - bottomExtent)

  return {
    apps: APP_ANGLES.map(({ key, angleDeg }) => ({
      key,
      ...point(cx, cy, angleDeg),
    })),
    chat: point(cx, cy, CHAT_ANGLE),
    cancel: point(cx, cy, CANCEL_ANGLE),
  }
}
