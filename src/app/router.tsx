import { createBrowserRouter, Link } from 'react-router-dom'
import { AdminPageHeader } from '@/components/admin/AdminPageHeader'
import { AdminLayout } from './layouts/AdminLayout'
import { CustomerLayout } from './layouts/CustomerLayout'

import { C01Entry } from '@/screens/customer/C01Entry'
import { C02Menu } from '@/screens/customer/C02Menu'
import { C17ProductDetail } from '@/screens/customer/C17ProductDetail'
import { C05Checkout } from '@/screens/customer/C05Checkout'
import { C07OrderTracking } from '@/screens/customer/C07OrderTracking'
import { C08Login } from '@/screens/customer/C08Login'
import { C09Account } from '@/screens/customer/C09Account'
import { C10Orders } from '@/screens/customer/C10Orders'
import { C11Favorites } from '@/screens/customer/C11Favorites'
import { C12Chat } from '@/screens/customer/C12Chat'
import { C13Notifications } from '@/screens/customer/C13Notifications'
import { C14Feedback } from '@/screens/customer/C14Feedback'
import { C15Settings } from '@/screens/customer/C15Settings'
import { C16ShopStatus } from '@/screens/customer/C16ShopStatus'
import { C18ChangePin } from '@/screens/customer/C18ChangePin'

import { A01Login } from '@/screens/admin/A01Login'
import { A02Dashboard } from '@/screens/admin/A02Dashboard'
import { A03OrderDetail } from '@/screens/admin/A03OrderDetail'
import { A05Categories } from '@/screens/admin/A05Categories'
import { A06Products } from '@/screens/admin/A06Products'
import { A07Templates } from '@/screens/admin/A07Templates'
import { A08Settings } from '@/screens/admin/A08Settings'
import { A09Customers } from '@/screens/admin/A09Customers'
import { A10Chat } from '@/screens/admin/A10Chat'
import { A11Feedback } from '@/screens/admin/A11Feedback'
import { A12Stats } from '@/screens/admin/A12Stats'
import { A13Qr } from '@/screens/admin/A13Qr'
import { A14Database } from '@/screens/admin/A14Database'
import { A15Variants } from '@/screens/admin/A15Variants'
import { A16OrderEntry } from '@/screens/admin/A16OrderEntry'

const adminNotFound = (
  <section className="admin-page">
    <AdminPageHeader
      actions={
        <Link to="/admin" className="button button--secondary">
          Về hàng đợi đơn
        </Link>
      }
    >
      <span className="admin-field__hint">Đường dẫn không tồn tại hoặc đã thay đổi.</span>
    </AdminPageHeader>
  </section>
)

const notFound = (
  <section className="screen-placeholder">
    <h1>Không tìm thấy trang</h1>
    <p className="screen-placeholder__note">
      Đường dẫn không tồn tại hoặc đã thay đổi.
    </p>
    <Link to="/" className="button button--secondary">
      Về trang đặt món
    </Link>
  </section>
)

/**
 * Route bám sát URL trong đặc tả (mục 5, 6).
 * C-03, C-04, C-06, A-04 là component/khối, không phải route.
 *
 * TODO: tách admin thành lazy route khi bundle lớn (khách không cần tải admin).
 */
export const router = createBrowserRouter([
  {
    path: '/',
    element: <CustomerLayout />,
    children: [
      { index: true, element: <C01Entry /> },
      { path: 'menu', element: <C02Menu /> },
      { path: 'menu/:productId', element: <C17ProductDetail /> },
      { path: 'checkout', element: <C05Checkout /> },
      { path: 'orders', element: <C10Orders /> },
      { path: 'orders/:id', element: <C07OrderTracking /> },
      { path: 'o/:publicId', element: <C07OrderTracking /> },
      { path: 'login', element: <C08Login /> },
      { path: 'change-pin', element: <C18ChangePin /> },
      { path: 'account', element: <C09Account /> },
      { path: 'favorites', element: <C11Favorites /> },
      { path: 'chat', element: <C12Chat /> },
      { path: 'notifications', element: <C13Notifications /> },
      { path: 'feedback', element: <C14Feedback /> },
      { path: 'settings', element: <C15Settings /> },
      { path: 'status', element: <C16ShopStatus /> },
      { path: '*', element: notFound },
    ],
  },
  { path: '/admin/login', element: <A01Login /> },
  {
    path: '/admin',
    element: <AdminLayout />,
    children: [
      { index: true, element: <A02Dashboard /> },
      { path: 'order-entry', element: <A16OrderEntry /> },
      { path: 'orders/:id', element: <A03OrderDetail /> },
      { path: 'categories', element: <A05Categories /> },
      { path: 'variants', element: <A15Variants /> },
      { path: 'products', element: <A06Products /> },
      { path: 'templates', element: <A07Templates /> },
      { path: 'settings', element: <A08Settings /> },
      { path: 'customers', element: <A09Customers /> },
      { path: 'customers/:customerId', element: <A09Customers /> },
      { path: 'chat', element: <A10Chat /> },
      { path: 'feedback', element: <A11Feedback /> },
      { path: 'stats', element: <A12Stats /> },
      { path: 'qr', element: <A13Qr /> },
      { path: 'database', element: <A14Database /> },
      { path: 'database/:table', element: <A14Database /> },
      { path: '*', element: adminNotFound },
    ],
  },
])

