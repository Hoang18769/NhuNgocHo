import { supabase } from '@/lib/supabase'
import type { Database } from '@/types/database'
import { bumpTable, cachedByRevision } from './cache'
import { MENU_TABLES } from './menu'
import { fetchMenuRevision } from './menuRevision'
import { matchesProductSearch } from './productSearch'

export type Category = Database['public']['Tables']['categories']['Row']
export type CategoryKind = Database['public']['Enums']['category_kind']
export type Product = Database['public']['Tables']['products']['Row']
export type VariantGroup = Database['public']['Tables']['variant_groups']['Row']
export type VariantChoice = Database['public']['Tables']['variant_choices']['Row']
export type VariantTemplate = Database['public']['Tables']['variant_templates']['Row']
export type VariantTemplateChoice =
  Database['public']['Tables']['variant_template_choices']['Row']
export type ToppingSuggestion =
  Database['public']['Tables']['product_topping_suggestions']['Row']

export type AdminMenuData = {
  categories: Category[]
  products: Product[]
  variantGroups: VariantGroup[]
  variantChoices: VariantChoice[]
  toppingSuggestions: ToppingSuggestion[]
  templates: VariantTemplate[]
  templateChoices: VariantTemplateChoice[]
}

/** Toàn bộ dữ liệu menu cho màn quản trị (thấy cả mục đã ẩn / ngừng bán). */
export const ADMIN_MENU_TABLES = [
  ...MENU_TABLES,
  'variant_templates',
  'variant_template_choices',
] as const

/** Dự phòng khi không đọc được revision server; bình thường so revision trước khi tải. */
const ADMIN_MENU_TTL_MS = 2 * 60_000

/** Đánh dấu cache menu cũ sau khi ghi thành công (kể cả khi realtime chưa nối). */
function touchMenu(): void {
  bumpTable(...MENU_TABLES)
}

function touchTemplates(): void {
  bumpTable('variant_templates', 'variant_template_choices')
}

async function loadAdminMenu(): Promise<AdminMenuData> {
  const [cats, prods, groups, choices, suggestions, templates, templateChoices] =
    await Promise.all([
      supabase.from('categories').select('*').order('sort_order').order('id'),
      supabase.from('products').select('*').order('sort_order').order('id'),
      supabase.from('variant_groups').select('*').order('sort_order').order('id'),
      supabase.from('variant_choices').select('*').order('sort_order').order('id'),
      supabase.from('product_topping_suggestions').select('*').order('sort_order'),
      supabase.from('variant_templates').select('*').order('name'),
      supabase.from('variant_template_choices').select('*').order('sort_order').order('id'),
    ])

  for (const result of [cats, prods, groups, choices, suggestions, templates, templateChoices]) {
    if (result.error) throw new Error(result.error.message)
  }

  return {
    categories: cats.data ?? [],
    products: prods.data ?? [],
    variantGroups: groups.data ?? [],
    variantChoices: choices.data ?? [],
    toppingSuggestions: suggestions.data ?? [],
    templates: templates.data ?? [],
    templateChoices: templateChoices.data ?? [],
  }
}

/**
 * D-77: A-06/A-07/A-15/A-16 dùng cache lưu qua localStorage; hỏi revision server
 * trước và chỉ tải lại 7 bảng khi revision mới hơn bản đã lưu. Sau mỗi lần lưu,
 * hàm ghi bên dưới vẫn đánh dấu cache cũ (dự phòng khi mất realtime/revision).
 */
export async function fetchAdminMenu(): Promise<AdminMenuData> {
  return cachedByRevision('menu:admin', loadAdminMenu, {
    tables: ADMIN_MENU_TABLES,
    ttlMs: ADMIN_MENU_TTL_MS,
    persist: true,
    getServerRevision: fetchMenuRevision,
  })
}

/** Danh mục kèm số món, dùng cho A-05 (không cho xoá khi còn món). */
export async function fetchCategoriesWithCounts(): Promise<
  (Category & { productCount: number; groupCount: number })[]
> {
  const [cats, prods, groups] = await Promise.all([
    supabase.from('categories').select('*').order('sort_order').order('id'),
    supabase.from('products').select('id, category_id'),
    supabase.from('variant_groups').select('category_id').not('category_id', 'is', null),
  ])
  if (cats.error) throw new Error(cats.error.message)
  if (prods.error) throw new Error(prods.error.message)
  if (groups.error) throw new Error(groups.error.message)

  const counts = new Map<number, number>()
  for (const product of prods.data ?? []) {
    counts.set(product.category_id, (counts.get(product.category_id) ?? 0) + 1)
  }
  const groupCounts = new Map<number, number>()
  for (const group of groups.data ?? []) {
    if (group.category_id == null) continue
    groupCounts.set(group.category_id, (groupCounts.get(group.category_id) ?? 0) + 1)
  }
  return (cats.data ?? []).map((category) => ({
    ...category,
    productCount: counts.get(category.id) ?? 0,
    groupCount: groupCounts.get(category.id) ?? 0,
  }))
}

export type CategoryInput = {
  name: string
  kind: CategoryKind
  is_active: boolean
  sort_order: number
}

export async function createCategory(input: CategoryInput): Promise<void> {
  const { error } = await supabase.from('categories').insert(input)
  if (error) throw new Error(error.message)
  bumpTable('categories')
}

export async function updateCategory(
  id: number,
  patch: Partial<CategoryInput>,
): Promise<void> {
  const { error } = await supabase.from('categories').update(patch).eq('id', id)
  if (error) throw new Error(error.message)
  bumpTable('categories')
}

export async function deleteCategory(id: number): Promise<void> {
  const { error } = await supabase.from('categories').delete().eq('id', id)
  if (error) throw new Error(error.message)
  bumpTable('categories')
}

/** Ghi lại thứ tự sau khi đổi chỗ (mỗi danh mục một dòng). */
export async function saveCategoryOrder(
  ordered: { id: number; sort_order: number }[],
): Promise<void> {
  for (const item of ordered) {
    const { error } = await supabase
      .from('categories')
      .update({ sort_order: item.sort_order })
      .eq('id', item.id)
    if (error) throw new Error(error.message)
  }
  bumpTable('categories')
}

export type ChoiceDraft = {
  /** Có id = lựa chọn đã tồn tại (sửa tại chỗ, giữ liên kết đơn cũ). */
  id?: number
  name: string
  price_delta: number
  is_default: boolean
  is_available: boolean
}

/** Nhóm mẫu lựa chọn dùng lại được (A-07), áp vào món bằng cách sao chép (FR-38). */
export type TemplateOption = {
  id: number
  name: string
  group_name: string
  min_select: number
  max_select: number
  choices: ChoiceDraft[]
}

/** Chuyển mẫu thành nhóm nháp để áp vào form món (sao chép, không liên kết). */
export function draftFromTemplate(template: TemplateOption): GroupDraft {
  return {
    name: template.group_name,
    min_select: template.min_select,
    max_select: template.max_select,
    choices: template.choices.map((choice) => ({
      name: choice.name,
      price_delta: choice.price_delta,
      is_default: choice.is_default,
      is_available: choice.is_available,
    })),
  }
}

export type GroupDraft = {
  id?: number
  name: string
  min_select: number
  max_select: number
  choices: ChoiceDraft[]
}

export type CategoryGroupDraft = {
  id?: number
  category_id: number
  name: string
  min_select: number
  max_select: number
  choices: ChoiceDraft[]
}

/**
 * FR-37a: lưu nhóm lựa chọn chung của danh mục.
 * Sửa tại chỗ theo id để giữ liên kết đơn cũ; sửa một chỗ áp ngay cho mọi món
 * trong danh mục (trừ món đang tùy chỉnh riêng cùng tên — D-47).
 */
export async function saveCategoryGroup(draft: CategoryGroupDraft): Promise<number> {
  const row = {
    category_id: draft.category_id,
    product_id: null,
    name: draft.name.trim(),
    min_select: draft.min_select,
    max_select: draft.max_select,
  }

  let groupId = draft.id
  if (groupId === undefined) {
    const existing = await supabase
      .from('variant_groups')
      .select('id, sort_order')
      .eq('category_id', draft.category_id)
    if (existing.error) throw new Error(existing.error.message)
    const nextOrder =
      (existing.data ?? []).reduce((max, item) => Math.max(max, item.sort_order), -1) + 1
    const { data, error } = await supabase
      .from('variant_groups')
      .insert({ ...row, sort_order: nextOrder })
      .select('id')
      .single()
    if (error || !data) throw new Error(error?.message ?? 'Không lưu được nhóm lựa chọn.')
    groupId = data.id
  } else {
    const { error } = await supabase.from('variant_groups').update(row).eq('id', groupId)
    if (error) throw new Error(error.message)
  }

  await saveChoices(groupId, draft.choices)
  touchMenu()
  return groupId
}

/** Xoá nhóm lựa chọn chung của danh mục (chỉ nhóm của danh mục, không xoá nhóm riêng của món). */
export async function deleteCategoryGroup(id: number): Promise<void> {
  const { error } = await supabase
    .from('variant_groups')
    .delete()
    .eq('id', id)
    .not('category_id', 'is', null)
  if (error) throw new Error(error.message)
  touchMenu()
}

export type ProductDraft = {
  id?: number
  category_id: number
  name: string
  description: string | null
  image_url: string | null
  unit: string
  base_price: number
  is_available: boolean
  is_active: boolean
  is_featured: boolean
  sort_order: number
  groups: GroupDraft[]
  topping_ids: number[]
}

/**
 * Lưu món + nhóm lựa chọn + topping gợi ý.
 * Nhóm lựa chọn được thay mới; đơn cũ giữ tên/giá đã chụp nên không đổi lịch sử.
 */
export async function saveProduct(draft: ProductDraft): Promise<number> {
  const row = {
    category_id: draft.category_id,
    name: draft.name.trim(),
    description: draft.description?.trim() ? draft.description.trim() : null,
    image_url: draft.image_url?.trim() ? draft.image_url.trim() : null,
    unit: draft.unit.trim(),
    base_price: draft.base_price,
    is_available: draft.is_available,
    is_active: draft.is_active,
    is_featured: draft.is_featured,
    sort_order: draft.sort_order,
  }

  let productId = draft.id
  if (productId === undefined) {
    const { data, error } = await supabase
      .from('products')
      .insert(row)
      .select('id')
      .single()
    if (error || !data) throw new Error(error?.message ?? 'Không thêm được món.')
    productId = data.id
  } else {
    const { error } = await supabase.from('products').update(row).eq('id', productId)
    if (error) throw new Error(error.message)
  }

  // Nhóm lựa chọn: sửa tại chỗ, chỉ xoá nhóm không còn trong form.
  // Không xoá-hết-rồi-tạo-lại, vì order_item_variants.choice_id tham chiếu choice
  // của đơn cũ (on delete set null) — làm vậy sẽ mất liên kết lịch sử.
  const existingGroups = draft.id === undefined
    ? []
    : ((await supabase.from('variant_groups').select('id').eq('product_id', productId)).data ??
      [])
  const keptGroupIds = new Set<number>()

  for (const [groupIndex, group] of draft.groups.entries()) {
    let groupId = group.id
    if (groupId === undefined) {
      const { data: groupRow, error: groupError } = await supabase
        .from('variant_groups')
        .insert({
          product_id: productId,
          name: group.name.trim(),
          min_select: group.min_select,
          max_select: group.max_select,
          sort_order: groupIndex,
        })
        .select('id')
        .single()
      if (groupError || !groupRow) {
        throw new Error(groupError?.message ?? 'Không lưu được nhóm lựa chọn.')
      }
      groupId = groupRow.id
    } else {
      const { error } = await supabase
        .from('variant_groups')
        .update({
          name: group.name.trim(),
          min_select: group.min_select,
          max_select: group.max_select,
          sort_order: groupIndex,
        })
        .eq('id', groupId)
      if (error) throw new Error(error.message)
    }
    keptGroupIds.add(groupId)

    await saveChoices(groupId, group.choices)
  }

  for (const existing of existingGroups) {
    if (!keptGroupIds.has(existing.id)) {
      const { error } = await supabase
        .from('variant_groups')
        .delete()
        .eq('id', existing.id)
      if (error) throw new Error(error.message)
    }
  }

  const { error: deleteToppingsError } = await supabase
    .from('product_topping_suggestions')
    .delete()
    .eq('product_id', productId)
  if (deleteToppingsError) throw new Error(deleteToppingsError.message)

  if (draft.topping_ids.length > 0) {
    const { error: toppingError } = await supabase
      .from('product_topping_suggestions')
      .insert(
        draft.topping_ids.map((toppingId, index) => ({
          product_id: productId as number,
          topping_id: toppingId,
          sort_order: index,
        })),
      )
    if (toppingError) throw new Error(toppingError.message)
  }

  touchMenu()
  return productId
}

/**
 * Lưu lựa chọn của một nhóm: sửa tại chỗ theo id, thêm mới, xoá cái không còn.
 * Giữ id cũ để order_item_variants của đơn cũ vẫn trỏ đúng lựa chọn.
 */
async function saveChoices(groupId: number, choices: ChoiceDraft[]): Promise<void> {
  const existing = (
    await supabase.from('variant_choices').select('id').eq('group_id', groupId)
  ).data
  const existingIds = new Set((existing ?? []).map((row) => row.id))
  const keptIds = new Set<number>()

  for (const [index, choice] of choices.entries()) {
    const row = {
      group_id: groupId,
      name: choice.name.trim(),
      price_delta: choice.price_delta,
      is_default: choice.is_default,
      is_available: choice.is_available,
      sort_order: index,
    }
    if (choice.id === undefined) {
      const { error } = await supabase.from('variant_choices').insert(row)
      if (error) throw new Error(error.message)
    } else {
      const { error } = await supabase
        .from('variant_choices')
        .update(row)
        .eq('id', choice.id)
      if (error) throw new Error(error.message)
      keptIds.add(choice.id)
    }
  }

  for (const id of existingIds) {
    if (!keptIds.has(id)) {
      const { error } = await supabase.from('variant_choices').delete().eq('id', id)
      if (error) throw new Error(error.message)
    }
  }
}

export async function setProductAvailability(
  id: number,
  isAvailable: boolean,
): Promise<void> {
  const { error } = await supabase
    .from('products')
    .update({ is_available: isAvailable })
    .eq('id', id)
  if (error) throw new Error(error.message)
  bumpTable('products')
}

export async function setProductActive(id: number, isActive: boolean): Promise<void> {
  const { error } = await supabase
    .from('products')
    .update({ is_active: isActive })
    .eq('id', id)
  if (error) throw new Error(error.message)
  bumpTable('products')
}

/** Nhân bản món: chép nhóm lựa chọn và topping gợi ý, đặt tên "(bản sao)". */
export async function duplicateProduct(
  source: Product,
  groups: VariantGroup[],
  choices: VariantChoice[],
  toppingIds: number[],
): Promise<void> {
  const { data, error } = await supabase
    .from('products')
    .insert({
      category_id: source.category_id,
      name: `${source.name} (bản sao)`,
      description: source.description,
      image_url: source.image_url,
      unit: source.unit,
      base_price: source.base_price,
      is_available: true,
      is_active: true,
      is_featured: false,
      sort_order: source.sort_order + 1,
    })
    .select('id')
    .single()
  if (error || !data) throw new Error(error?.message ?? 'Không nhân bản được món.')

  for (const group of groups) {
    const { data: groupRow, error: groupError } = await supabase
      .from('variant_groups')
      .insert({
        product_id: data.id,
        name: group.name,
        min_select: group.min_select,
        max_select: group.max_select,
        sort_order: group.sort_order,
      })
      .select('id')
      .single()
    if (groupError || !groupRow) {
      throw new Error(groupError?.message ?? 'Không chép được nhóm lựa chọn.')
    }
    const groupChoices = choices.filter((choice) => choice.group_id === group.id)
    if (groupChoices.length > 0) {
      const { error: choiceError } = await supabase.from('variant_choices').insert(
        groupChoices.map((choice) => ({
          group_id: groupRow.id,
          name: choice.name,
          price_delta: choice.price_delta,
          is_default: choice.is_default,
          is_available: choice.is_available,
          sort_order: choice.sort_order,
        })),
      )
      if (choiceError) throw new Error(choiceError.message)
    }
  }

  if (toppingIds.length > 0) {
    const { error: toppingError } = await supabase
      .from('product_topping_suggestions')
      .insert(
        toppingIds.map((toppingId, index) => ({
          product_id: data.id,
          topping_id: toppingId,
          sort_order: index,
        })),
      )
    if (toppingError) throw new Error(toppingError.message)
  }

  touchMenu()
}

export type TemplateDraft = {
  id?: number
  name: string
  group_name: string
  min_select: number
  max_select: number
  choices: ChoiceDraft[]
}

export async function saveTemplate(draft: TemplateDraft): Promise<void> {
  const row = {
    name: draft.name.trim(),
    group_name: draft.group_name.trim(),
    min_select: draft.min_select,
    max_select: draft.max_select,
  }

  let templateId = draft.id
  if (templateId === undefined) {
    const { data, error } = await supabase
      .from('variant_templates')
      .insert(row)
      .select('id')
      .single()
    if (error || !data) throw new Error(error?.message ?? 'Không thêm được mẫu.')
    templateId = data.id
  } else {
    const { error } = await supabase
      .from('variant_templates')
      .update(row)
      .eq('id', templateId)
    if (error) throw new Error(error.message)
  }

  const { error: deleteError } = await supabase
    .from('variant_template_choices')
    .delete()
    .eq('template_id', templateId)
  if (deleteError) throw new Error(deleteError.message)

  if (draft.choices.length > 0) {
    const { error: choiceError } = await supabase
      .from('variant_template_choices')
      .insert(
        draft.choices.map((choice, index) => ({
          template_id: templateId as number,
          name: choice.name.trim(),
          price_delta: choice.price_delta,
          is_default: choice.is_default,
          sort_order: index,
        })),
      )
    if (choiceError) throw new Error(choiceError.message)
  }
  touchTemplates()
}

/** Mẫu không gắn với đơn nên xoá được; xoá kèm lựa chọn qua khoá ngoại. */
export async function deleteTemplate(id: number): Promise<void> {
  const { error } = await supabase.from('variant_templates').delete().eq('id', id)
  if (error) throw new Error(error.message)
  touchTemplates()
}

/**
 * Lượt bán theo món, tính từ order_items của các đơn không bị huỷ.
 * Chỉ đọc — không cần cột mới trong schema.
 */
export async function fetchSalesCounts(): Promise<Map<number, number>> {
  const { data, error } = await supabase
    .from('order_items')
    .select('product_id, quantity, orders!inner(status)')
    .neq('orders.status', 'cancelled')
    .limit(20000)
  if (error) throw new Error(error.message)

  const counts = new Map<number, number>()
  for (const row of data ?? []) {
    if (row.product_id == null) continue
    counts.set(row.product_id, (counts.get(row.product_id) ?? 0) + (row.quantity ?? 0))
  }
  return counts
}

/** Cột sắp xếp cho bảng món (đẩy xuống ORDER BY của Postgres). */
export type ProductSortKey =
  | 'default'
  | 'category'
  | 'price-asc'
  | 'price-desc'
  | 'name-asc'
  | 'sales-desc'

export type ProductQuery = {
  search?: string
  categoryId?: number | 'all'
  sort?: ProductSortKey
}

/**
 * Truy vấn bảng món có lọc/tìm/sắp Ở PHÍA DB.
 * Tìm theo tên + mô tả, bỏ dấu tiếng Việt và tách từ (không lọc được bằng ilike
 * vì Postgres so khớp dấu), nên lọc sau khi tải danh sách đã lọc danh mục.
 * Gọi sau khi debounce ô tìm kiếm và sau khi đổi bộ lọc/sắp xếp.
 */
export async function fetchProducts(query: ProductQuery = {}): Promise<Product[]> {
  let request = supabase.from('products').select('*')

  if (query.categoryId !== undefined && query.categoryId !== 'all') {
    request = request.eq('category_id', query.categoryId)
  }

  switch (query.sort) {
    case 'price-asc':
      request = request.order('base_price', { ascending: true })
      break
    case 'price-desc':
      request = request.order('base_price', { ascending: false })
      break
    case 'name-asc':
      request = request.order('name', { ascending: true })
      break
    case 'category':
      request = request.order('category_id', { ascending: true }).order('sort_order')
      break
    default:
      request = request.order('sort_order').order('id')
  }

  const { data, error } = await request.limit(2000)
  if (error) throw new Error(error.message)
  const search = query.search?.trim()
  const rows = data ?? []
  return search ? rows.filter((product) => matchesProductSearch(product, search)) : rows
}

/** Chỉ danh mục, cho bộ lọc của trang món. */
export async function fetchCategories(): Promise<Category[]> {
  const { data, error } = await supabase
    .from('categories')
    .select('*')
    .order('sort_order')
    .order('id')
  if (error) throw new Error(error.message)
  return data ?? []
}
