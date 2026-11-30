import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useAdminChrome } from './nav'

/**
 * Màn hình gắn nút và bộ lọc của mình vào header CHUNG của layout.
 * Dùng portal vào khe DOM của header: heading vẫn do layout giữ (không bao giờ
 * mất), còn input nằm trong cây component của màn nên gõ không bị lag.
 */
export function AdminPageHeader({
  actions,
  children,
}: {
  actions?: ReactNode
  children?: ReactNode
}) {
  const { actionsSlot, filtersSlot } = useAdminChrome()

  return (
    <>
      {actions && actionsSlot ? createPortal(actions, actionsSlot) : null}
      {children && filtersSlot ? createPortal(children, filtersSlot) : null}
    </>
  )
}
