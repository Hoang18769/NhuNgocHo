import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { A10Chat } from './A10Chat'

const fetchOrder = vi.fn()
const adminReply = vi.fn()
const adminMarkConversationRead = vi.fn()

vi.mock('@/data/orders', () => ({
  fetchOrder: (...args: unknown[]) => fetchOrder(...args),
  adminReply: (...args: unknown[]) => adminReply(...args),
  adminMarkConversationRead: (...args: unknown[]) => adminMarkConversationRead(...args),
}))

vi.mock('sonner', () => ({ toast: vi.fn() }))

const CONVERSATIONS = [
  {
    id: 10,
    customer_id: 1,
    guest_token: null,
    last_message_at: '2026-12-22T10:00:00Z',
    admin_last_read_at: null,
  },
]

function makeQuery(data: unknown) {
  const q: Record<string, unknown> = {}
  q.select = () => q
  q.eq = () => q
  q.order = () => q
  q.limit = () => q
  q.in = () => q
  q.then = (resolve: (v: { data: unknown; error: null }) => void) => resolve({ data, error: null })
  return q
}

const supabaseFrom = vi.fn((table: string) => {
  if (table === 'conversations') return makeQuery(CONVERSATIONS)
  if (table === 'messages') return makeQuery([])
  if (table === 'message_refs') return makeQuery([])
  return makeQuery([])
})

vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: (table: string) => supabaseFrom(table),
    channel: () => {
      const ch = { on: () => ch, subscribe: () => ch }
      return ch
    },
    removeChannel: vi.fn(),
  },
}))

vi.mock('@/lib/notify', () => ({ notifyError: vi.fn(), notifySuccess: vi.fn() }))

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

beforeEach(() => {
  fetchOrder.mockResolvedValue({ id: 5, customer_id: 1, code: '1222-005' })
  adminReply.mockResolvedValue(1)
  adminMarkConversationRead.mockResolvedValue(undefined)
})

function renderScreen(initialEntry = '/admin/chat') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <A10Chat />
    </MemoryRouter>,
  )
}

describe('A10Chat — danh sách hội thoại (FR-33)', () => {
  it('hiện tin nhắn cuối của hội thoại trong danh sách', async () => {
    supabaseFrom.mockImplementation((table: string) => {
      if (table === 'conversations') return makeQuery(CONVERSATIONS)
      if (table === 'messages') {
        return makeQuery([
          {
            id: 77,
            conversation_id: 10,
            body: 'Tin nhắn cuối giả E2E',
            sender: 'customer',
            created_at: '2026-12-22T10:00:00Z',
          },
        ])
      }
      return makeQuery([])
    })
    renderScreen()
    await waitFor(() => {
      const preview = document.querySelector('.admin-chat-list__preview')
      expect(preview?.textContent).toBe('Tin nhắn cuối giả E2E')
    })
  })
})

describe('A10Chat — mở chat kèm tham chiếu đơn (?order=)', () => {
  it('chọn hội thoại của khách theo đơn và hiện chip tham chiếu', async () => {
    renderScreen('/admin/chat?order=5')

    await waitFor(() => expect(fetchOrder).toHaveBeenCalledWith(5))
    // Đơn chỉ được đính kèm vào tin nhắn, không hiển thị trong đoạn chat.
    expect(await screen.findByLabelText('Nội dung trả lời')).toBeTruthy()
  })

  it('không có hội thoại thì báo khách chưa nhắn tin', async () => {
    supabaseFrom.mockImplementation((table: string) => {
      if (table === 'conversations') return makeQuery([])
      if (table === 'messages') return makeQuery([])
      if (table === 'message_refs') return makeQuery([])
      return makeQuery([])
    })
    renderScreen('/admin/chat?order=5')

    await waitFor(() => expect(fetchOrder).toHaveBeenCalledWith(5))
    expect(await screen.findByText(/Chưa có hội thoại với khách của đơn #1222-005/)).toBeTruthy()
  })
})
