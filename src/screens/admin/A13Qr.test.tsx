import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { A13Qr } from './A13Qr'
import type { QrKeyHistoryRow } from '@/data/qr'

vi.mock('@/components/admin/AdminPageHeader', () => ({
  AdminPageHeader: ({ actions, children }: { actions?: ReactNode; children?: ReactNode }) => (
    <div>
      {actions}
      {children}
    </div>
  ),
}))

const fetchActiveShopQrToken = vi.fn()
const fetchQrKeyHistory = vi.fn()
const rotateShopQr = vi.fn()

vi.mock('@/data/qr', async () => {
  const actual = await vi.importActual<typeof import('@/data/qr')>('@/data/qr')
  return {
    ...actual,
    fetchActiveShopQrToken: (...args: unknown[]) => fetchActiveShopQrToken(...args),
    fetchQrKeyHistory: (...args: unknown[]) => fetchQrKeyHistory(...args),
    rotateShopQr: (...args: unknown[]) => rotateShopQr(...args),
  }
})

vi.mock('@/lib/notify', () => ({ notifyError: vi.fn() }))

const HISTORY: QrKeyHistoryRow[] = [
  {
    id: 2,
    action: 'rotate',
    changed_at: '2026-12-22T10:00:00Z',
    changed_by_name: 'Chị Hoa',
  },
  {
    id: 1,
    action: 'create',
    changed_at: '2026-12-01T09:00:00Z',
    changed_by_name: 'Chị Hoa',
  },
]

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

function renderQr() {
  return render(
    <MemoryRouter>
      <A13Qr />
    </MemoryRouter>,
  )
}

describe('A13Qr — FR-42/BR-43', () => {
  beforeEach(() => {
    fetchActiveShopQrToken.mockResolvedValue('token-dang-dung')
    fetchQrKeyHistory.mockResolvedValue(HISTORY)
    rotateShopQr.mockResolvedValue(undefined)
  })

  it('hiện mã đang dùng, nút tải ảnh và lịch sử đổi khoá có người đổi', async () => {
    renderQr()

    expect(await screen.findByText('Mã đang dùng')).toBeTruthy()
    expect(screen.getByText(/token-dang-dung/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Tải ảnh QR' })).toBeTruthy()
    expect(screen.getByText('Đổi khoá')).toBeTruthy()
    expect(screen.getByText('Tạo mã')).toBeTruthy()
    expect(screen.getAllByText(/Chị Hoa/)).toHaveLength(2)
  })

  it('bấm đổi mã gọi RPC xoay khoá sau khi xác nhận', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
    renderQr()

    const button = await screen.findByRole('button', { name: 'Đổi sang mã mới' })
    fireEvent.click(button)

    await waitFor(() => expect(rotateShopQr).toHaveBeenCalledTimes(1))
    expect(confirm).toHaveBeenCalled()
  })

  it('không có mã thì hiện trạng thái rỗng và nút tạo mã', async () => {
    fetchActiveShopQrToken.mockResolvedValue(null)
    fetchQrKeyHistory.mockResolvedValue([])
    renderQr()

    expect(await screen.findByText('Chưa có mã QR')).toBeTruthy()
    expect(screen.getAllByRole('button', { name: '+ Tạo mã QR' }).length).toBeGreaterThan(0)
  })
})
