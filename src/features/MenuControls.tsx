import { LayoutGrid, List } from 'lucide-react'
import type { MenuGroup } from '@/features/MenuCatalog'

type MenuControlsProps = {
  groups: MenuGroup[]
  hasQuery: boolean
  activeCategory: number | 'other' | null
  viewMode: MenuView
  onSelectCategory: (categoryId: number | 'other' | null) => void
  onViewModeChange: (view: MenuView) => void
}

export type MenuView = 'grid' | 'list'

export function MenuControls({
  groups,
  hasQuery,
  activeCategory,
  viewMode,
  onSelectCategory,
  onViewModeChange,
}: MenuControlsProps) {
  return (
    <div className="menu-toolbar">
      {!hasQuery && (
        <nav className="menu-categories" aria-label="Danh mục món">
          <button
            type="button"
            className={`category-chip${activeCategory === null ? ' active' : ''}`}
            aria-pressed={activeCategory === null}
            onClick={() => onSelectCategory(null)}
          >
            Tất cả
          </button>
          {groups.map((group) => (
            <button
              key={group.id}
              type="button"
              className={`category-chip${activeCategory === group.id ? ' active' : ''}`}
              aria-pressed={activeCategory === group.id}
              onClick={() => onSelectCategory(group.id)}
            >
              {group.name}
            </button>
          ))}
        </nav>
      )}
      <div className="menu-view-control" role="group" aria-label="Kiểu hiển thị món">
        <button
          type="button"
          aria-label="Hiển thị dạng lưới"
          aria-pressed={viewMode === 'grid'}
          onClick={() => onViewModeChange('grid')}
        >
          <LayoutGrid aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="Hiển thị dạng danh sách"
          aria-pressed={viewMode === 'list'}
          onClick={() => onViewModeChange('list')}
        >
          <List aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}
