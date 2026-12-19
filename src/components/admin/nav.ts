import { createContext, useContext } from 'react'

/**
 * Layout quản trị làm chủ heading và nút mở điều hướng.
 * Màn hình gắn nút/bộ lọc vào khe DOM của header bằng portal
 * (không qua state) nên ô nhập phản hồi tức thì.
 */
export type AdminChromeValue = {
  openNav: () => void
  title: string
  actionsSlot: HTMLElement | null
  filtersSlot: HTMLElement | null
  titleSlot: HTMLElement | null
}

export const AdminChromeContext = createContext<AdminChromeValue | null>(null)

export function useAdminChrome(): AdminChromeValue {
  return (
    useContext(AdminChromeContext) ?? {
      openNav: () => {},
      title: '',
      actionsSlot: null,
      filtersSlot: null,
      titleSlot: null,
    }
  )
}
