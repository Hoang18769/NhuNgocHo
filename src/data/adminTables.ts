import { supabase } from '@/lib/supabase'

/**
 * Truy vấn động cho trang CSDL của quản lý quán.
 *
 * Vì tên bảng đến từ danh mục (runtime), kiểu sinh từ schema không dùng trực
 * tiếp được. Mọi cast nằm ở MỘT chỗ trong file này; component không gọi
 * Supabase (E-18).
 */

export type RowRecord = Record<string, unknown>

type QueryError = { message: string } | null

type SelectBuilder = {
  order(column: string, options?: { ascending?: boolean }): SelectBuilder
  or(filter: string): SelectBuilder
  eq(column: string, value: unknown): SelectBuilder
  limit(count: number): PromiseLike<{ data: RowRecord[]; error: QueryError }>
  range(
    from: number,
    to: number,
  ): PromiseLike<{ data: RowRecord[]; error: QueryError; count?: number | null }>
}

type UpdateBuilder = PromiseLike<{ error: QueryError }> & {
  eq(column: string, value: unknown): UpdateBuilder
}

type DeleteBuilder = PromiseLike<{ error: QueryError }> & {
  eq(column: string, value: unknown): DeleteBuilder
}

type InsertBuilder = {
  select(columns: string): {
    single(): PromiseLike<{ data: RowRecord | null; error: QueryError }>
  }
}

type DynamicTable = {
  select(columns: string, options?: { count?: 'exact' }): SelectBuilder
  update(values: RowRecord): UpdateBuilder
  insert(values: RowRecord): InsertBuilder
  delete(): DeleteBuilder
}

type DynamicClient = { from(name: string): DynamicTable }

const db = supabase as unknown as DynamicClient

export const PAGE_SIZE = 50

export type TablePage = {
  rows: RowRecord[]
  total: number
}

/** Một trang dữ liệu; tìm theo chuỗi trên mọi cột kiểu chữ nếu có. */
export async function fetchTablePage(
  table: string,
  options: { offset?: number; limit?: number; search?: string; orderBy?: string },
): Promise<TablePage> {
  const offset = options.offset ?? 0
  const limit = options.limit ?? PAGE_SIZE

  let query = db.from(table).select('*', { count: 'exact' })

  const search = options.search?.trim()
  if (search) {
    const columns = await fetchTextColumns(table)
    if (columns.length > 0) {
      const needle = sanitizeSearch(search)
      const filter = columns.map((column) => `${column}.ilike."%${needle}%"`).join(',')
      query = query.or(filter)
    }
  }

  if (options.orderBy) {
    query = query.order(options.orderBy, { ascending: true })
  }

  const { data, error, count } = await query.range(offset, offset + limit - 1)
  if (error) throw new Error(error.message)
  return { rows: data ?? [], total: count ?? data?.length ?? 0 }
}

/** Toàn bộ dòng (có giới hạn an toàn) để xuất CSV. */
export async function fetchAllRows(table: string): Promise<RowRecord[]> {
  const { data, error } = await db.from(table).select('*').limit(5000)
  if (error) throw new Error(error.message)
  return data ?? []
}

/** Sửa một dòng theo khoá chính (có thể nhiều cột). */
export async function updateRow(
  table: string,
  key: RowRecord,
  values: RowRecord,
): Promise<void> {
  let mutation = db.from(table).update(values)
  for (const [column, value] of Object.entries(key)) {
    mutation = mutation.eq(column, value)
  }
  const { error } = await mutation
  if (error) throw new Error(error.message)
}

/** Thêm một dòng, trả về dòng vừa tạo (cần cho bước lưu nhóm lựa chọn). */
export async function insertRow(
  table: string,
  values: RowRecord,
): Promise<RowRecord> {
  const { data, error } = await db.from(table).insert(values).select('*').single()
  if (error) throw new Error(error.message)
  return data ?? {}
}

/** Xoá một dòng theo khoá chính. */
export async function deleteRow(table: string, key: RowRecord): Promise<void> {
  let mutation = db.from(table).delete()
  for (const [column, value] of Object.entries(key)) {
    mutation = mutation.eq(column, value)
  }
  const { error } = await mutation
  if (error) throw new Error(error.message)
}

/** Đếm số dòng của một bảng, lọc theo cột nếu cần (dùng trước khi cho xoá). */
export async function countRows(
  table: string,
  filter?: { column: string; value: unknown },
): Promise<number> {
  let query = db.from(table).select('*', { count: 'exact' })
  if (filter) query = query.eq(filter.column, filter.value)
  const { data, error, count } = await query.range(0, 0)
  if (error) throw new Error(error.message)
  return count ?? data?.length ?? 0
}

/** Toàn bộ dòng, lọc theo cột (dùng cho màn quản trị theo danh mục/món). */
export async function fetchRows(
  table: string,
  options?: { orderBy?: string; ascending?: boolean; filter?: { column: string; value: unknown } },
): Promise<RowRecord[]> {
  let query = db.from(table).select('*')
  if (options?.filter) query = query.eq(options.filter.column, options.filter.value)
  if (options?.orderBy) {
    query = query.order(options.orderBy, { ascending: options.ascending ?? true })
  }
  const { data, error } = await query.limit(5000)
  if (error) throw new Error(error.message)
  return data ?? []
}

const textColumnsCache = new Map<string, string[]>()

/**
 * Cột kiểu chữ của bảng, dò từ dữ liệu mẫu rồi thử `ilike` từng cột.
 * PostgREST trả cả cột ngày giờ, uuid, enum dưới dạng chuỗi nên không thể chỉ
 * dựa vào `typeof value === 'string'`; thử từng cột một lần cho chắc rồi nhớ
 * lại để lần tìm sau không phải dò lại. Bảng rỗng thì trả [] — khi đó tìm kiếm
 * được bỏ qua thay vì lỗi.
 */
async function fetchTextColumns(table: string): Promise<string[]> {
  const cached = textColumnsCache.get(table)
  if (cached) return cached
  const { data, error } = await db.from(table).select('*').limit(20)
  if (error) return []
  const sample = data ?? []
  if (sample.length === 0) {
    textColumnsCache.set(table, [])
    return []
  }
  const candidates = new Set<string>()
  for (const row of sample) {
    for (const [column, value] of Object.entries(row)) {
      if (value === null || typeof value === 'string') candidates.add(column)
    }
  }
  const probes = await Promise.all(
    [...candidates].map(async (column) => {
      const { error: probeError } = await db
        .from(table)
        .select(column)
        .or(`${column}.ilike."%a%"`)
        .limit(1)
      return probeError ? null : column
    }),
  )
  const columns = probes.filter((column): column is string => column !== null)
  textColumnsCache.set(table, columns)
  return columns
}

/** Bỏ ký tự có nghĩa trong cú pháp lọc của PostgREST. */
function sanitizeSearch(value: string): string {
  return value.replace(/[,()"%\\]/g, ' ').trim()
}
