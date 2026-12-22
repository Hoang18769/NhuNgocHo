import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { C12Chat } from './C12Chat'

const getCurrentCustomer = vi.fn()
const ensureConversation = vi.fn()
const fetchMessages = vi.fn()
const sendCustomerMessage = vi.fn()
const fetchCustomerMessageRefs = vi.fn()
const ensureGuestConversation = vi.fn()
const fetchGuestMessages = vi.fn()
const sendGuestMessage = vi.fn()

vi.mock('@/lib/supabase', () => ({
  supabase: {
    channel: () => {
      const channel = { on: () => channel, subscribe: () => channel }
      return channel
    },
    removeChannel: vi.fn(),
  },
}))
vi.mock('@/data/customerAuth', () => ({
  getCurrentCustomer: (...args: unknown[]) => getCurrentCustomer(...args),
}))
vi.mock('@/data/customerActivity', () => ({
  ensureConversation: (...args: unknown[]) => ensureConversation(...args),
  fetchMessages: (...args: unknown[]) => fetchMessages(...args),
  sendCustomerMessage: (...args: unknown[]) => sendCustomerMessage(...args),
  fetchCustomerMessageRefs: (...args: unknown[]) => fetchCustomerMessageRefs(...args),
  ensureGuestConversation: (...args: unknown[]) => ensureGuestConversation(...args),
  fetchGuestMessages: (...args: unknown[]) => fetchGuestMessages(...args),
  sendGuestMessage: (...args: unknown[]) => sendGuestMessage(...args),
  getGuestToken: () => 'guest-token-test',
}))
vi.mock('@/lib/notify', () => ({
  notifyError: vi.fn(),
  notifyInfo: vi.fn(),
  notifySuccess: vi.fn(),
}))

vi.mock('@/data/customerOrders', () => ({
  fetchCustomerOrderById: vi.fn(),
  fetchOrderByPublicId: vi.fn(),
}))

const GUEST_NOTICE = /Bạn đang chat với tư cách vãng lai/

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn()
  sessionStorage.clear()
  getCurrentCustomer.mockResolvedValue(null)
  ensureGuestConversation.mockResolvedValue({ id: 1 })
  fetchGuestMessages.mockResolvedValue([])
  fetchCustomerMessageRefs.mockResolvedValue([])
  ensureConversation.mockResolvedValue({ id: 2 })
  fetchMessages.mockResolvedValue([])
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  sessionStorage.clear()
})

function renderScreen() {
  return render(
    <MemoryRouter>
      <C12Chat />
    </MemoryRouter>,
  )
}

describe('C12Chat — thông báo vãng lai và bộ soạn tin', () => {
  it('khách vãng lai thấy thông báo trong đầu đoạn chat, ẩn được, không có bộ đếm kí tự', async () => {
    renderScreen()

    const notice = await screen.findByText(GUEST_NOTICE)
    expect(notice.closest('.customer-chat__messages')).not.toBeNull()
    expect(screen.queryByText('0/1000')).toBeNull()
    expect(document.querySelector('.customer-chat__counter')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Ẩn thông báo chat vãng lai' }))
    expect(screen.queryByText(GUEST_NOTICE)).toBeNull()
    expect(sessionStorage.getItem('nhungocho.chatGuestNoticeDismissed')).toBe('1')
  })

  it('khách đã đăng nhập không thấy thông báo vãng lai', async () => {
    getCurrentCustomer.mockResolvedValue({ id: 1, account_status: 'verified' })
    renderScreen()

    await waitFor(() => expect(ensureConversation).toHaveBeenCalled())
    expect(screen.queryByText(GUEST_NOTICE)).toBeNull()
  })
})
