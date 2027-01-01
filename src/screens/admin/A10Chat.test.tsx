import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { A10Chat } from './A10Chat'

const fetchOrder = vi.fn()
const adminReply = vi.fn()
const adminMarkConversationRead = vi.fn()
const findOrderConversation = vi.fn()
const ensureOrderConversation = vi.fn()

vi.mock('@/data/orders', async () => {
  const actual = await vi.importActual<typeof import('@/data/orders')>('@/data/orders')
  return {
    ...actual,
    fetchOrder: (...args: unknown[]) => fetchOrder(...args),
    adminReply: (...args: unknown[]) => adminReply(...args),
    adminMarkConversationRead: (...args: unknown[]) => adminMarkConversationRead(...args),
    findOrderConversation: (...args: unknown[]) => findOrderConversation(...args),
    ensureOrderConversation: (...args: unknown[]) => ensureOrderConversation(...args),
  }
})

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

const NEW_CONVERSATION = {
  id: 99,
  customer_id: 1,
  guest_token: null,
  channel: 'web',
  status: 'open',
  handled_by: 'human',
  last_message_at: '2026-12-22T10:00:00Z',
  created_at: '2026-12-22T10:00:00Z',
  admin_last_read_at: null,
}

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
  supabaseFrom.mockImplementation((table: string) => {
    if (table === 'conversations') return makeQuery(CONVERSATIONS)
    if (table === 'messages') return makeQuery([])
    if (table === 'message_refs') return makeQuery([])
    return makeQuery([])
  })
})

beforeEach(() => {
  fetchOrder.mockResolvedValue({ id: 5, customer_id: 1, guest_token: null, code: '1222-005' })
  adminReply.mockResolvedValue(1)
  adminMarkConversationRead.mockResolvedValue(undefined)
  findOrderConversation.mockResolvedValue(CONVERSATIONS[0])
  ensureOrderConversation.mockResolvedValue(NEW_CONVERSATION)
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
  it('chọn hội thoại của khách theo đơn và hiện ngữ cảnh đơn', async () => {
    renderScreen('/admin/chat?order=5')

    await waitFor(() => expect(fetchOrder).toHaveBeenCalledWith(5))
    await waitFor(() =>
      expect(findOrderConversation).toHaveBeenCalledWith({ kind: 'customer', customerId: 1 }),
    )
    expect(await screen.findByLabelText('Nội dung trả lời')).toBeTruthy()
    expect(await screen.findByText('Đang nhắn về đơn #1222-005')).toBeTruthy()
  })

  it('chưa có hội thoại thì soạn nháp và tạo hội thoại ở lần gửi đầu', async () => {
    findOrderConversation.mockResolvedValue(null)
    renderScreen('/admin/chat?order=5')

    expect(
      await screen.findByText(/Chưa có hội thoại với khách của đơn #1222-005/),
    ).toBeTruthy()
    const textarea = screen.getByLabelText('Nội dung trả lời')
    fireEvent.change(textarea, { target: { value: 'Chào bạn' } })
    fireEvent.click(screen.getByRole('button', { name: 'Gửi tin nhắn' }))

    await waitFor(() =>
      expect(ensureOrderConversation).toHaveBeenCalledWith({ kind: 'customer', customerId: 1 }),
    )
    await waitFor(() =>
      expect(adminReply).toHaveBeenCalledWith(99, 'Chào bạn', { orderId: 5 }),
    )
  })

  it('đơn khách vãng lai dùng guest_token để tìm và tạo hội thoại', async () => {
    fetchOrder.mockResolvedValue({
      id: 6,
      customer_id: null,
      guest_token: 'guest-token-123456',
      code: '1222-006',
    })
    findOrderConversation.mockResolvedValue(null)
    ensureOrderConversation.mockResolvedValue({
      ...NEW_CONVERSATION,
      customer_id: null,
      guest_token: 'guest-token-123456',
    })
    renderScreen('/admin/chat?order=6')

    const textarea = await screen.findByLabelText('Nội dung trả lời')
    await waitFor(() =>
      expect(findOrderConversation).toHaveBeenCalledWith({
        kind: 'guest',
        guestToken: 'guest-token-123456',
      }),
    )
    fireEvent.change(textarea, { target: { value: 'Đơn của bạn đây' } })
    fireEvent.click(screen.getByRole('button', { name: 'Gửi tin nhắn' }))

    await waitFor(() =>
      expect(ensureOrderConversation).toHaveBeenCalledWith({
        kind: 'guest',
        guestToken: 'guest-token-123456',
      }),
    )
    await waitFor(() =>
      expect(adminReply).toHaveBeenCalledWith(99, 'Đơn của bạn đây', { orderId: 6 }),
    )
  })

  it('đơn không có khách hay mã vãng lai thì báo không nhắn được', async () => {
    fetchOrder.mockResolvedValue({
      id: 7,
      customer_id: null,
      guest_token: null,
      code: '1222-007',
    })
    renderScreen('/admin/chat?order=7')

    expect(
      await screen.findByText(/Đơn #1222-007 không có khách hàng hay thiết bị khách vãng lai/),
    ).toBeTruthy()
    expect(findOrderConversation).not.toHaveBeenCalled()
    expect(screen.queryByLabelText('Nội dung trả lời')).toBeNull()
  })

  it('không tải được đơn thì báo lỗi thay vì treo', async () => {
    fetchOrder.mockRejectedValue(new Error('boom'))
    renderScreen('/admin/chat?order=5')

    expect(await screen.findByText(/Không tải được đơn #5/)).toBeTruthy()
    expect(screen.queryByLabelText('Nội dung trả lời')).toBeNull()
  })
})
