import { useEffect, useId, useRef, useState } from 'react'
import { LogOut, User } from 'lucide-react'

/**
 * Menu tài khoản quản trị (A-01): bấm icon là mở menu có tên đăng nhập và
 * Đăng xuất, không điều hướng sang /admin/login khi đã đăng nhập.
 *
 * Đóng khi: bấm ra ngoài, bấm Escape, hoặc chọn một mục.
 */
export function AdminAccountMenu({
  displayName,
  onSignOut,
}: {
  displayName: string | null
  onSignOut: () => void | Promise<void>
}) {
  const [open, setOpen] = useState(false)
  const menuId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return

    function onPointerDown(event: MouseEvent | TouchEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false)
        buttonRef.current?.focus()
        return
      }
      if (event.key === 'Tab') {
        setOpen(false)
        return
      }
      const items = Array.from(
        rootRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [],
      )
      if (items.length === 0) return
      const index = items.indexOf(document.activeElement as HTMLElement)
      let next = -1
      if (event.key === 'ArrowDown') next = index < 0 ? 0 : (index + 1) % items.length
      else if (event.key === 'ArrowUp') next = index <= 0 ? items.length - 1 : index - 1
      else if (event.key === 'Home') next = 0
      else if (event.key === 'End') next = items.length - 1
      if (next === -1) return
      event.preventDefault()
      items[next]?.focus()
    }

    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('touchstart', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    rootRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('touchstart', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const label = displayName?.trim() ? displayName : 'Quản trị viên'

  return (
    <div className="admin-account" ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className={open ? 'icon-button active' : 'icon-button'}
        aria-label="Tài khoản quản trị"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((value) => !value)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown') {
            event.preventDefault()
            setOpen(true)
          }
        }}
      >
        <User />
      </button>

      {open ? (
        <div className="admin-account__menu" role="menu" id={menuId} aria-label="Tài khoản quản trị">
          <div className="admin-account__head">
            <span className="admin-account__name">{label}</span>
            <span className="admin-account__meta">Tài khoản quản trị</span>
          </div>
          <button
            type="button"
            role="menuitem"
            className="admin-account__item"
            onClick={() => {
              setOpen(false)
              void onSignOut()
            }}
          >
            <LogOut aria-hidden="true" />
            Đăng xuất
          </button>
        </div>
      ) : null}
    </div>
  )
}
