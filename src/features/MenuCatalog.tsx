import type { Product } from '@/data/menu'
import { ProductCard } from '@/features/ProductCard'

export type MenuGroup = {
  id: number | 'other'
  name: string
  products: Product[]
}

type MenuCatalogProps = {
  groups: MenuGroup[]
  hasQuery: boolean
  searchResults: Product[]
  viewMode: 'grid' | 'list'
  setCategoryRef: (id: number | 'other') => (element: HTMLElement | null) => void
  menuSectionsRef: { current: HTMLDivElement | null }
  onAdd: (product: Product) => void
  onViewDetails: (product: Product) => void
  onClearSearch: () => void
}

export function MenuCatalog({
  groups,
  hasQuery,
  searchResults,
  viewMode,
  setCategoryRef,
  menuSectionsRef,
  onAdd,
  onViewDetails,
  onClearSearch,
}: MenuCatalogProps) {
  return (
    <div className="menu-sections" ref={menuSectionsRef}>
      {hasQuery ? (
        <section className="menu-section" aria-labelledby="menu-search-heading">
          <div className="menu-section__heading-row">
            <h2 className="category-heading" id="menu-search-heading">Kết quả tìm kiếm</h2>
            <span className="menu-results-count">{searchResults.length} món</span>
          </div>
          {searchResults.length === 0 ? (
            <div className="menu-search-empty" role="status">
              <h3>Chưa tìm thấy món phù hợp</h3>
              <p>Thử tên món khác hoặc xoá từ khoá để xem toàn bộ thực đơn.</p>
              <button type="button" className="menu-search-empty__clear" onClick={onClearSearch}>Xoá tìm kiếm</button>
            </div>
          ) : (
            <div className={`menu-grid${viewMode === 'list' ? ' menu-grid--list' : ''}`}>
              {searchResults.map((product) => (
                <ProductCard key={product.id} product={product} view={viewMode} onAdd={onAdd} onViewDetails={onViewDetails} />
              ))}
            </div>
          )}
        </section>
      ) : (
        groups.map((group) => (
          <section
            key={group.id}
            ref={setCategoryRef(group.id)}
            id={`category-${group.id}`}
            data-category-id={group.id}
            className="menu-section"
          >
            <h2 className="category-heading">{group.name}</h2>
            <div className={`menu-grid${viewMode === 'list' ? ' menu-grid--list' : ''}`}>
              {group.products.map((product) => (
                <ProductCard key={product.id} product={product} view={viewMode} onAdd={onAdd} onViewDetails={onViewDetails} />
              ))}
            </div>
          </section>
        ))
      )}
    </div>
  )
}
