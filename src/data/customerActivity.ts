import { supabase } from '@/lib/supabase'
import type { Database } from '@/types/database'
import { getCurrentCustomer } from './customerAuth'

export type Favorite = Database['public']['Tables']['customer_favorites']['Row']
export type Notification = Database['public']['Tables']['notifications']['Row']
export type Conversation = Database['public']['Tables']['conversations']['Row']
export type Message = Database['public']['Tables']['messages']['Row']
export type MessageRef = Database['public']['Tables']['message_refs']['Row']
export type Feedback = Database['public']['Tables']['feedback']['Row']

export type FavoriteProduct = {
  id: number
  name: string
  unit: string
  basePrice: number
  imageUrl: string | null
  categoryName: string | null
  isAvailable: boolean
}

async function requireCustomerId(): Promise<number> {
  const customer = await getCurrentCustomer()
  if (!customer) throw new Error('LOGIN_REQUIRED')
  return customer.id
}

// ---------------- Yêu thích (FR-20, BR-58) ----------------

export async function fetchFavorites(): Promise<FavoriteProduct[]> {
  const { data, error } = await supabase
    .from('customer_favorites')
    .select('product_id, created_at, products ( id, name, unit, base_price, image_url, is_available, categories ( name ) )')
    .order('created_at', { ascending: false })
  if (error) throw new Error(error.message)

  return (data ?? []).flatMap((row) => {
    const product = row.products
    if (!product) return []
    return [{
      id: product.id,
      name: product.name,
      unit: product.unit,
      basePrice: product.base_price,
      imageUrl: product.image_url,
      categoryName: product.categories?.name ?? null,
      isAvailable: product.is_available,
    }]
  })
}

export async function addFavorite(productId: number): Promise<void> {
  const customerId = await requireCustomerId()
  const { error } = await supabase
    .from('customer_favorites')
    .insert({ customer_id: customerId, product_id: productId })
  // Trùng khoá chính nghĩa là đã yêu thích rồi — không phải lỗi.
  if (error && !/duplicate key/i.test(error.message)) throw new Error(error.message)
}

export async function removeFavorite(productId: number): Promise<void> {
  const customerId = await requireCustomerId()
  const { error } = await supabase
    .from('customer_favorites')
    .delete()
    .eq('customer_id', customerId)
    .eq('product_id', productId)
  if (error) throw new Error(error.message)
}

// ---------------- Thông báo (FR-20, BR-56/BR-57) ----------------

export async function fetchNotifications(): Promise<Notification[]> {
  const { data, error } = await supabase
    .from('notifications')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100)
  if (error) throw new Error(error.message)
  return data ?? []
}

export async function fetchUnreadNotificationCount(): Promise<number> {
  const { count, error } = await supabase
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .is('read_at', null)
  if (error) throw new Error(error.message)
  return count ?? 0
}

export async function markNotificationRead(id: number): Promise<void> {
  const { error } = await supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('id', id)
    .is('read_at', null)
  if (error) throw new Error(error.message)
}

export async function markAllNotificationsRead(): Promise<void> {
  const { error } = await supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .is('read_at', null)
  if (error) throw new Error(error.message)
}

// ---------------- Chat (FR-21, BR-53) ----------------

/** Mỗi khách đăng nhập có đúng một hội thoại với quán; tạo khi chưa có. */
export async function ensureConversation(): Promise<Conversation> {
  const customerId = await requireCustomerId()

  const { data: existing, error: readError } = await supabase
    .from('conversations')
    .select('*')
    .eq('customer_id', customerId)
    .maybeSingle()
  if (readError) throw new Error(readError.message)
  if (existing) return existing

  const { data: created, error } = await supabase
    .from('conversations')
    .insert({ customer_id: customerId })
    .select('*')
    .single()
  if (error || !created) throw new Error(error?.message ?? 'Chưa tạo được hội thoại.')
  return created
}

export async function fetchMessages(conversationId: number): Promise<Message[]> {
  // Lấy 200 tin MỚI NHẤT (giảm dần rồi đảo lại thành cũ → mới để hiển thị).
  const { data, error } = await supabase
    .from('messages')
    .select('*')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(200)
  if (error) throw new Error(error.message)
  return (data ?? []).slice().reverse()
}

/** Đọc tham chiếu (đơn/món) của các tin trong hội thoại (khách đọc được refs của chính mình). */
export async function fetchCustomerMessageRefs(conversationId: number): Promise<MessageRef[]> {
  const { data: msgs } = await supabase
    .from('messages')
    .select('id')
    .eq('conversation_id', conversationId)
  const ids = (msgs ?? []).map((m: { id: number }) => m.id)
  if (ids.length === 0) return []
  const { data, error } = await supabase
    .from('message_refs')
    .select('*')
    .in('message_id', ids)
  if (error) throw new Error(error.message)
  return (data ?? []) as MessageRef[]
}

export async function sendCustomerMessage(
  conversationId: number,
  body: string,
  orderId?: number,
): Promise<void> {
  const text = body.trim()
  if (!text) throw new Error('EMPTY_MESSAGE')

  const { error } = await supabase.rpc('customer_send_message', {
    p_conversation_id: conversationId,
    p_body: text,
    p_order_id: orderId ?? undefined,
  })
  if (error) throw new Error(error.message)
}

// ---------------- Chat vãng lai (FR-21, BR-53) ----------------

const GUEST_TOKEN_KEY = 'nhungocho.guest_chat_token'

/** Sinh hoặc lấy guest_token từ localStorage. */
export function getGuestToken(): string {
  try {
    const existing = localStorage.getItem(GUEST_TOKEN_KEY)
    if (existing && existing.trim()) return existing
  } catch {
    // localStorage không khả dụng (SSR/privacy mode): sinh token tạm.
  }
  const token = (typeof crypto !== 'undefined' && 'randomUUID' in crypto)
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`
  try {
    localStorage.setItem(GUEST_TOKEN_KEY, token)
  } catch {
    // Bỏ qua; token chỉ sống trong phiên này.
  }
  return token
}

let guestConversationPromise: Promise<Conversation> | null = null

/** Hội thoại vãng lai: tạo/lấy theo guest_token.
 *  Gộp các lần gọi đồng thời (React StrictMode, nhiều component) thành một
 *  request; nếu vẫn đụng unique(guest_token) do tab khác vừa chèn thì gọi lại
 *  một lần để lấy hội thoại đã có. */
export function ensureGuestConversation(): Promise<Conversation> {
  if (!guestConversationPromise) {
    guestConversationPromise = ensureGuestConversationOnce().catch((err) => {
      guestConversationPromise = null
      throw err
    })
  }
  return guestConversationPromise
}

async function ensureGuestConversationOnce(): Promise<Conversation> {
  const token = getGuestToken()
  let result = await supabase.rpc('guest_ensure_conversation', { p_guest_token: token })
  const isDuplicate =
    result.error &&
    /duplicate key|23505/i.test(`${result.error.code ?? ''} ${result.error.message ?? ''}`)
  if (isDuplicate) {
    result = await supabase.rpc('guest_ensure_conversation', { p_guest_token: token })
  }
  if (result.error) throw new Error(result.error.message)
  // RPC trả về bigint (id). Tạo object Conversation tối thiểu.
  const id = Number(result.data)
  return {
    id,
    customer_id: null,
    guest_token: token,
    channel: 'web',
    status: 'open',
    handled_by: 'human',
    last_message_at: new Date().toISOString(),
    created_at: new Date().toISOString(),
    customer_last_read_at: null,
    admin_last_read_at: null,
  }
}

export async function fetchGuestMessages(guestToken: string): Promise<Message[]> {
  const { data, error } = await supabase.rpc('guest_fetch_messages', { p_guest_token: guestToken })
  if (error) throw new Error(error.message)
  return (data ?? []) as Message[]
}

export async function sendGuestMessage(guestToken: string, body: string): Promise<void> {
  const text = body.trim()
  if (!text) throw new Error('EMPTY_MESSAGE')
  const { error } = await supabase.rpc('guest_send_message', { p_guest_token: guestToken, p_body: text })
  if (error) throw new Error(error.message)
}

export async function sendFeedback(input: {
  rating: number | null
  message: string
  contact: string | null
}): Promise<void> {
  const text = input.message.trim()
  if (!text) throw new Error('MESSAGE_REQUIRED')
  if (text.length > 2000) throw new Error('MESSAGE_TOO_LONG')

  const customer = await getCurrentCustomer()

  const { error } = await supabase.from('feedback').insert({
    customer_id: customer?.id ?? null,
    rating: input.rating,
    message: text,
    contact: input.contact?.trim() || null,
    status: 'new',
  })
  if (error) throw new Error(error.message)
}
