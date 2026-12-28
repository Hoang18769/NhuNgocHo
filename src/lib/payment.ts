import type { Database } from '@/types/database'

/** Hình thức thanh toán theo enum `public.payment_method` (BR-36, D-59). */
export type PaymentMethod = Database['public']['Enums']['payment_method']

/** Thứ tự nút xoay vòng ở A-16: Tiền mặt → MoMo → Chuyển khoản → Tiền mặt. */
export const PAYMENT_METHODS: readonly PaymentMethod[] = ['cash', 'momo', 'transfer']

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'Tiền mặt',
  momo: 'MoMo',
  transfer: 'Chuyển khoản',
}

export function paymentMethodLabel(value: string | null | undefined): string {
  if (!value) return '—'
  return PAYMENT_METHOD_LABELS[value as PaymentMethod] ?? value
}

export function nextPaymentMethod(current: PaymentMethod): PaymentMethod {
  const index = PAYMENT_METHODS.indexOf(current)
  return PAYMENT_METHODS[(index + 1) % PAYMENT_METHODS.length] ?? 'cash'
}
