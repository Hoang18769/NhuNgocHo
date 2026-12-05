import { useState } from 'react'
import { ArrowRight, Heart, Plus, RotateCcw, UtensilsCrossed } from 'lucide-react'
import { Link } from 'react-router-dom'
import { CustomerPage, CustomerPanel, PrototypeNotice } from './CustomerScreenUI'
import { formatDemoPrice } from './customerFormat'

type Favorite = { id: number; name: string; description: string; category: string; price: number }
const initialFavorites: Favorite[] = [
  { id: 1, name: 'Cơm gà sốt cay', description: 'Gà giòn phủ sốt cay kiểu Hàn, ăn kèm cơm nóng.', category: 'Cơm', price: 89000 },
  { id: 2, name: 'Tokbokki phô mai', description: 'Bánh gạo dẻo, sốt cay ngọt và phô mai kéo sợi.', category: 'Món Hàn', price: 63000 },
  { id: 3, name: 'Trà đào cam sả', description: 'Trà thanh mát, đào vàng và một chút hương sả.', category: 'Thức uống', price: 39000 },
]

export function C11Favorites() {
  const [favorites, setFavorites] = useState(initialFavorites)
  const [removed, setRemoved] = useState<Favorite | null>(null)
  function remove(item: Favorite) {
    setFavorites((items) => items.filter((favorite) => favorite.id !== item.id))
    setRemoved(item)
  }
  function undo() {
    if (!removed) return
    setFavorites((items) => [...items, removed].sort((a, b) => a.id - b.id))
    setRemoved(null)
  }
  return (
    <CustomerPage title="Món bạn yêu thích" description="Lưu lại những món bạn muốn gọi lần sau.">
      <PrototypeNotice>Danh sách món mẫu, chỉ thay đổi trong phiên này. Đăng nhập và đồng bộ yêu thích chưa kết nối.</PrototypeNotice>
      <CustomerPanel title={`${favorites.length} món đã lưu`} description="Chọn một món để xem chi tiết trong thực đơn.">
        {removed ? <div className="customer-undo-note" role="status"><span>Đã bỏ “{removed.name}” khỏi danh sách.</span><button type="button" onClick={undo}><RotateCcw aria-hidden="true" /> Hoàn tác</button></div> : null}
        {favorites.length ? <div className="customer-favorite-list">{favorites.map((item) => <article className="customer-favorite-card" key={item.id}>
          <div className="customer-favorite-card__visual" aria-hidden="true"><UtensilsCrossed /></div>
          <div className="customer-favorite-card__content"><span className="customer-category-label">{item.category}</span><h3>{item.name}</h3><p>{item.description}</p><strong>{formatDemoPrice(item.price)}</strong></div>
          <div className="customer-favorite-card__actions"><button type="button" className="customer-icon-action is-favorite" aria-label={`Bỏ yêu thích ${item.name}`} onClick={() => remove(item)}><Heart aria-hidden="true" fill="currentColor" /></button><Link to="/menu" className="button button--secondary"><span>Xem thực đơn</span><ArrowRight aria-hidden="true" /></Link></div>
        </article>)}</div> : <div className="customer-empty-state"><Heart aria-hidden="true" /><strong>Danh sách yêu thích đang trống</strong><p>Chạm vào biểu tượng trái tim trên món ăn để lưu lại.</p><Link to="/menu" className="button button--primary"><Plus aria-hidden="true" /> Khám phá thực đơn</Link></div>}
      </CustomerPanel>
    </CustomerPage>
  )
}
