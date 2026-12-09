import { describe, expect, it } from 'vitest'
import { proposalView } from './proposal'
import type { ProposalState } from './proposal'

const base: ProposalState = {
  status: 'request',
  deliveryFee: 0,
  adjustmentAmount: 0,
  awaitingCustomer: false,
  customerConfirmedAt: null,
}

describe('proposalView (FR-15)', () => {
  it('không hiện gì khi đơn không phải request', () => {
    expect(proposalView({ ...base, status: 'new', deliveryFee: 15000, awaitingCustomer: true })).toBe('none')
    expect(proposalView({ ...base, status: 'cancelled', deliveryFee: 15000 })).toBe('none')
    expect(proposalView({ ...base, status: 'completed', adjustmentAmount: -5000 })).toBe('none')
  })

  it('không hiện gì khi quán chưa đề xuất gì', () => {
    expect(proposalView(base)).toBe('none')
  })

  it('hiện 2 nút khi quán đã báo phí và chờ khách', () => {
    expect(proposalView({ ...base, deliveryFee: 15000, awaitingCustomer: true })).toBe('awaiting')
  })

  it('hiện 2 nút khi đề xuất là điều chỉnh giá, cả tăng và giảm', () => {
    expect(proposalView({ ...base, adjustmentAmount: -5000, awaitingCustomer: true })).toBe('awaiting')
    expect(proposalView({ ...base, adjustmentAmount: 5000, awaitingCustomer: true })).toBe('awaiting')
  })

  it('đã đồng ý thì hiện trạng thái chờ quán, không hiện nút (BR-21)', () => {
    expect(
      proposalView({ ...base, deliveryFee: 15000, customerConfirmedAt: '2026-12-08T10:00:00Z' }),
    ).toBe('confirmed')
  })

  it('đã đồng ý thì không hiện nút dù cờ awaiting còn sót (BR-29)', () => {
    expect(
      proposalView({
        ...base,
        deliveryFee: 15000,
        awaitingCustomer: true,
        customerConfirmedAt: '2026-12-08T10:00:00Z',
      }),
    ).toBe('confirmed')
  })

  it('phí 0 và điều chỉnh 0 không tính là đề xuất', () => {
    expect(proposalView({ ...base, awaitingCustomer: true })).toBe('none')
  })

  it('có đề xuất nhưng quán chưa đặt cờ chờ khách thì vẫn là chờ quán', () => {
    expect(proposalView({ ...base, deliveryFee: 15000 })).toBe('waiting_admin')
  })
})
