import { useEffect, useRef } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent, RefObject } from 'react'

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',')

/**
 * Bàn phím cho hộp thoại quản trị:
 * - Escape đóng hộp thoại.
 * - Tab/Shift+Tab quay vòng trong hộp thoại (không thoát ra nền).
 * - Tự focus phần tử đầu tiên (hoặc `initialFocusRef`) khi mở.
 * - Trả focus về phần tử đã focus trước khi mở.
 */
export function useDialogKeyboard({
  open,
  onClose,
  containerRef,
  initialFocusRef,
}: {
  open: boolean
  onClose: () => void
  containerRef: RefObject<HTMLElement | null>
  initialFocusRef?: RefObject<HTMLElement | null>
}) {
  const onCloseRef = useRef(onClose)

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    if (!open) return
    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null

    const focusInitial = () => {
      const target =
        initialFocusRef?.current ??
        containerRef.current?.querySelector<HTMLElement>(FOCUSABLE_SELECTOR)
      target?.focus()
    }
    focusInitial()

    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented) return

      if (event.key === 'Escape') {
        event.preventDefault()
        onCloseRef.current()
        return
      }

      if (event.key !== 'Tab') return
      const root = containerRef.current
      if (!root) return
      const items = Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))
      if (items.length === 0) {
        event.preventDefault()
        root.focus()
        return
      }
      const first = items[0]
      const last = items[items.length - 1]
      if (!first || !last) return
      const active = document.activeElement

      if (event.shiftKey) {
        if (active === first || !root.contains(active)) {
          event.preventDefault()
          last.focus()
        }
        return
      }
      if (active === last || !root.contains(active)) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      if (previouslyFocused?.isConnected) previouslyFocused.focus()
    }
  }, [open, containerRef, initialFocusRef])
}

/**
 * Điều hướng bàn phím cho một `role="tablist"`: ArrowLeft/ArrowRight,
 * ArrowUp/ArrowDown, Home, End. Tab được chọn ngay khi focus (automatic activation).
 * Gắn vào phần tử bao quanh các tab có `role="tab"`.
 */
export function handleTabListKeyDown(event: ReactKeyboardEvent<HTMLElement>) {
  const { key } = event
  if (
    key !== 'ArrowRight' &&
    key !== 'ArrowLeft' &&
    key !== 'ArrowDown' &&
    key !== 'ArrowUp' &&
    key !== 'Home' &&
    key !== 'End'
  ) {
    return
  }

  const tabs = Array.from(
    event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]'),
  ).filter((tab) => !tab.hasAttribute('disabled') && tab.getAttribute('aria-disabled') !== 'true')
  if (tabs.length === 0) return

  const activeIndex = tabs.indexOf(document.activeElement as HTMLElement)
  const start = activeIndex === -1 ? 0 : activeIndex
  let nextIndex = start
  if (key === 'Home') nextIndex = 0
  else if (key === 'End') nextIndex = tabs.length - 1
  else if (key === 'ArrowRight' || key === 'ArrowDown') nextIndex = (start + 1) % tabs.length
  else nextIndex = (start - 1 + tabs.length) % tabs.length

  event.preventDefault()
  const next = tabs[nextIndex]
  next?.focus()
  next?.click()
}
