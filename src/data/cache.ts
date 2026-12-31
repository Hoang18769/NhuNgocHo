import { supabase } from '@/lib/supabase'

/**
 * Cache cho dữ liệu ít đổi (NFR-08, NFR-11).
 *
 * Cơ chế "biết có dữ liệu mới": mỗi bảng có một bản đếm `revision` trong bộ
 * nhớ. Mọi sự kiện realtime của bảng đó tăng bản đếm. Entry cache ghi lại bản
 * đếm tại lúc tải, nên một entry còn tươi khi:
 *   - chưa quá TTL, và
 *   - bản đếm của mọi bảng liên quan không đổi (tức là chưa có dữ liệu mới).
 * Khi đó mở lại màn dùng luôn dữ liệu của lần gọi gần nhất, không gọi API.
 *
 * Nếu kênh realtime mất (hoặc sự kiện xảy ra lúc app đóng), TTL là chốt chặn
 * để dữ liệu không cũ vô hạn. Dữ liệu riêng của khách (đơn, chat, yêu thích,
 * hồ sơ) không ghi xuống localStorage.
 */

type CacheEntry = {
  data: unknown
  /** Lúc tải xong (ms). */
  at: number
  /** Bản đếm của các bảng liên quan tại lúc tải. */
  revisions: Record<string, number>
  /** Phiên bản dữ liệu phía server tại lúc tải (D-77, nếu có). */
  serverRevision?: number
}

const memory = new Map<string, CacheEntry>()
const revisions = new Map<string, number>()
const inflight = new Map<string, Promise<unknown>>()

const STORAGE_PREFIX = 'nhungocho.cache.v1:'
/** Tiền tố của các entry chứa dữ liệu riêng; xoá khi đăng xuất. */
const PERSONAL_PREFIXES = ['customer:', 'orders:', 'favorites:', 'messages:', 'chat:']

export type CacheOptions = {
  /** Các bảng mà dữ liệu phụ thuộc. Bảng nào đổi thì cache cũ đi. */
  tables?: readonly string[]
  /** Thời gian coi là tươi khi không nhận được sự kiện realtime. */
  ttlMs: number
  /** Lưu qua lần mở lại. Chỉ dùng cho dữ liệu công khai. */
  persist?: boolean
  /** Trả `false` để không cache kết quả này (ví dụ "chưa có hồ sơ"). */
  shouldCache?: (data: unknown) => boolean
}

export function tableRevision(table: string): number {
  return revisions.get(table) ?? 0
}

function snapshotRevisions(tables: readonly string[] | undefined): Record<string, number> {
  const snapshot: Record<string, number> = {}
  for (const table of tables ?? []) snapshot[table] = tableRevision(table)
  return snapshot
}

function isFresh(entry: CacheEntry, options: CacheOptions): boolean {
  if (Date.now() - entry.at > options.ttlMs) return false
  for (const [table, revision] of Object.entries(entry.revisions)) {
    if (tableRevision(table) !== revision) return false
  }
  return true
}

function storageKey(key: string): string {
  return STORAGE_PREFIX + key
}

function readStorage(key: string): CacheEntry | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(storageKey(key))
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<CacheEntry> | null
    if (!parsed || typeof parsed.at !== 'number' || !('data' in parsed)) return null
    const entry: CacheEntry = { data: parsed.data, at: parsed.at, revisions: parsed.revisions ?? {} }
    if (typeof parsed.serverRevision === 'number') entry.serverRevision = parsed.serverRevision
    return entry
  } catch {
    return null
  }
}

function writeStorage(key: string, entry: CacheEntry): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(storageKey(key), JSON.stringify(entry))
  } catch {
    // Hết dung lượng hoặc trình duyệt chặn: cache trong bộ nhớ vẫn chạy.
  }
}

function readEntry(key: string, persist: boolean): CacheEntry | null {
  const entry = memory.get(key) ?? (persist ? readStorage(key) : null)
  if (!entry) return null
  // Entry lấy từ localStorage được đưa vào bộ nhớ để lần sau không phải đọc lại.
  memory.set(key, entry)
  return entry
}

/**
 * Đọc dữ liệu cache mà không gọi mạng. Trả `null` khi chưa từng tải.
 * Dùng khi cần vẽ ngay nội dung cũ trước khi làm mới.
 */
export function peekCache<T>(key: string, persist = false): T | null {
  const entry = readEntry(key, persist)
  return entry ? (entry.data as T) : null
}

/** Tuổi của entry (ms), hoặc `null` nếu chưa có. */
export function cacheAge(key: string, persist = false): number | null {
  const entry = readEntry(key, persist)
  return entry ? Date.now() - entry.at : null
}

/**
 * Trả dữ liệu cache nếu còn tươi; ngược lại gọi `fetcher` đúng một lần cho mỗi
 * key (các lời gọi song song dùng chung promise).
 */
export async function cachedFetch<T>(
  key: string,
  fetcher: () => Promise<T>,
  options: CacheOptions,
): Promise<T> {
  const entry = readEntry(key, options.persist ?? false)
  if (entry && isFresh(entry, options)) return entry.data as T

  const pending = inflight.get(key)
  if (pending) return pending as Promise<T>

  const request = fetcher()
    .then((data) => {
      const next: CacheEntry = {
        data,
        at: Date.now(),
        revisions: snapshotRevisions(options.tables),
      }
      if (options.shouldCache ? options.shouldCache(data) : true) {
        memory.set(key, next)
        if (options.persist) writeStorage(key, next)
      }
      return data
    })
    .finally(() => {
      inflight.delete(key)
    })

  inflight.set(key, request)
  return request
}

export type RevisionCacheOptions = {
  /** Các bảng mà dữ liệu phụ thuộc (dùng khi không đọc được revision server). */
  tables?: readonly string[]
  /** Thời gian coi là tươi khi không đọc được revision server. */
  ttlMs: number
  /** Lưu qua lần mở lại (chỉ dữ liệu công khai). */
  persist?: boolean
  /** Đọc phiên bản dữ liệu phía server; `null`/lỗi thì quay về TTL + bảng. */
  getServerRevision: () => Promise<number | null>
}

/**
 * Cache theo phiên bản phía server (D-77): luôn hỏi revision server trước.
 * Chỉ tải lại toàn bộ dữ liệu khi revision server mới hơn revision đã lưu;
 * bằng hoặc cũ hơn thì dùng cache, không gọi fetcher. Nếu không đọc được
 * revision server (mất mạng, migration chưa áp), quay về hành vi cũ: dùng
 * cache còn tươi theo TTL + bảng, hết hạn thì tải lại; tải lỗi mà có cache
 * thì trả cache cũ để app vẫn dùng được.
 */
export async function cachedByRevision<T>(
  key: string,
  fetcher: () => Promise<T>,
  options: RevisionCacheOptions,
): Promise<T> {
  const pending = inflight.get(key)
  if (pending) return pending as Promise<T>

  const request = (async () => {
    const entry = readEntry(key, options.persist ?? false)
    let serverRevision: number | null = null
    try {
      const value = await options.getServerRevision()
      if (typeof value === 'number' && Number.isFinite(value)) serverRevision = value
    } catch {
      serverRevision = null
    }

    if (
      entry &&
      serverRevision !== null &&
      typeof entry.serverRevision === 'number' &&
      serverRevision <= entry.serverRevision
    ) {
      return entry.data as T
    }

    const ttlOptions: CacheOptions = { tables: options.tables, ttlMs: options.ttlMs }
    if (entry && serverRevision === null && isFresh(entry, ttlOptions)) {
      return entry.data as T
    }

    let data: T
    try {
      data = await fetcher()
    } catch (error) {
      if (entry && serverRevision === null) return entry.data as T
      throw error
    }

    const next: CacheEntry = {
      data,
      at: Date.now(),
      revisions: snapshotRevisions(options.tables),
    }
    if (serverRevision !== null) next.serverRevision = serverRevision
    memory.set(key, next)
    if (options.persist) writeStorage(key, next)
    return data
  })().finally(() => {
    inflight.delete(key)
  })

  inflight.set(key, request)
  return request
}

/** Đánh dấu bảng vừa có dữ liệu mới; mọi entry phụ thuộc bảng đó thành cũ. */
export function bumpTable(...tables: string[]): void {
  for (const table of tables) revisions.set(table, tableRevision(table) + 1)
}

/** Xoá cache dữ liệu riêng (đăng xuất, đổi tài khoản). */
export function clearPersonalCache(): void {
  for (const key of [...memory.keys()]) {
    if (PERSONAL_PREFIXES.some((prefix) => key.startsWith(prefix))) memory.delete(key)
  }
  for (const key of [...inflight.keys()]) {
    if (PERSONAL_PREFIXES.some((prefix) => key.startsWith(prefix))) inflight.delete(key)
  }
  if (typeof window === 'undefined') return
  try {
    for (let i = window.localStorage.length - 1; i >= 0; i -= 1) {
      const key = window.localStorage.key(i)
      if (key?.startsWith(STORAGE_PREFIX)) {
        const name = key.slice(STORAGE_PREFIX.length)
        if (PERSONAL_PREFIXES.some((prefix) => name.startsWith(prefix))) window.localStorage.removeItem(key)
      }
    }
  } catch {
    // Trình duyệt chặn localStorage: không còn gì để xoá.
  }
}

/** Xoá toàn bộ cache (chỉ dùng cho test hoặc khi đổi cấu hình). */
export function clearCache(): void {
  memory.clear()
  inflight.clear()
  revisions.clear()
  if (typeof window === 'undefined') return
  try {
    for (let i = window.localStorage.length - 1; i >= 0; i -= 1) {
      const key = window.localStorage.key(i)
      if (key?.startsWith(STORAGE_PREFIX)) window.localStorage.removeItem(key)
    }
  } catch {
    // Bỏ qua khi localStorage không dùng được.
  }
}

/**
 * Bảng mà cache dùng để biết dữ liệu mới. Phải khớp cache từng màn và phải nằm
 * trong publication `supabase_realtime` (migration `20261216100000`).
 */
export const CACHE_TABLES = [
  'categories',
  'products',
  'variant_groups',
  'variant_choices',
  'product_topping_suggestions',
  'variant_templates',
  'variant_template_choices',
  'shop_settings',
  'customers',
  'orders',
  'conversations',
  'messages',
] as const

let cacheChannel: ReturnType<typeof supabase.channel> | null = null

/**
 * Mở một kênh realtime duy nhất cho toàn app để đánh dấu cache cũ. Gọi một lần
 * ở `main.tsx`. Khi kênh mất, TTL của từng entry vẫn bảo đảm dữ liệu được làm
 * mới; không cần dựng thêm kênh riêng cho từng màn.
 */
export function startCacheInvalidation(tables: readonly string[] = CACHE_TABLES): () => void {
  if (typeof window === 'undefined') return () => {}

  const auth = supabase.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT' || event === 'SIGNED_IN') clearPersonalCache()
  })

  if (cacheChannel) {
    return () => auth.data.subscription.unsubscribe()
  }

  const channel = supabase.channel('data-cache-invalidation')
  for (const table of tables) {
    channel.on('postgres_changes', { event: '*', schema: 'public', table }, () => {
      bumpTable(table)
    })
  }
  channel.subscribe()
  cacheChannel = channel

  return () => {
    auth.data.subscription.unsubscribe()
    if (cacheChannel) {
      void supabase.removeChannel(cacheChannel)
      cacheChannel = null
    }
  }
}
