/** Bỏ dấu tiếng Việt, đ → d và chữ thường để tìm kiếm không phân biệt dấu. */
export function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLocaleLowerCase('vi')
}

/** Tách truy vấn thành các từ đã bỏ dấu; bỏ khoảng trắng dư. */
export function searchTokens(query: string): string[] {
  const normalized = normalizeSearchText(query).trim()
  return normalized ? normalized.split(/\s+/) : []
}

/**
 * Khớp mọi từ trong truy vấn với tên hoặc mô tả (đã bỏ dấu).
 * Không phân biệt hoa/thường; truy vấn rỗng luôn khớp.
 */
export function matchesProductSearch(
  product: { name: string; description: string | null },
  query: string,
): boolean {
  const tokens = searchTokens(query)
  if (tokens.length === 0) return true
  const haystack = normalizeSearchText(`${product.name} ${product.description ?? ''}`)
  return tokens.every((token) => haystack.includes(token))
}
