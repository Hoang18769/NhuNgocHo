import { useState } from 'react'
import { NavLink } from 'react-router-dom'
import { CalendarClock, ShoppingBag, Store } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useCart } from '@/features/cart'

/**
 * C-01 — Trang vào đặt (`/`).
 * Chọn cách nhận hàng: lấy ngay tại quán, hẹn giờ lấy, giao tận nơi.
 * Theo Phase 1–4: ảnh món thật là trọng tâm, chữ thường (không IN HOA),
 * Korean Red cho CTA, Warm Cream làm nền.
 *
 * Chưa làm (thuộc Phase 5 và backend): đọc `v_public_settings` để khoá nút khi
 * đóng cửa/tạm ngưng, và chuyển sang đăng nhập với hai nhánh cần tài khoản.
 */
export function C01Entry() {
  const [bannerOk, setBannerOk] = useState(true)
  // Chọn cách nhận hàng ở đây thì C-04 biết hiện dòng phí ship / thời gian giao.
  const { setOrderType } = useCart()

  return (
    <div className="landing">
      <section
        className={
          bannerOk ? 'landing__hero' : 'landing__hero landing__hero--no-banner'
        }
        aria-labelledby="landing-title"
      >
        <div className="landing__hero-copy">
          <p className="landing__eyebrow">Món Hàn nấu tại quán</p>
          <h1 className="landing__hero-title" id="landing-title">
            Đặt món Như Ngọc Hồ, nhận nóng hổi
          </h1>
          <p className="landing__hero-sub">
            Gà nướng, kimbap, tteokbokki, ramyeon và bibimbap. Đặt online, lấy tại
            quán hoặc giao tận nơi.
          </p>
          <div className="landing__hero-actions">
            <Button asChild size="lg">
              <NavLink to="/menu">Xem menu</NavLink>
            </Button>
          </div>
        </div>

        {/* Banner: ảnh món thật. Ảnh lỗi/không có thì bỏ hẳn khối, không để ô trống. */}
        {bannerOk ? (
          <div className="landing__banner">
            <img
              src="/images/landing-banner.webp"
              alt="Món Hàn tại quán Như Ngọc Hồ"
              loading="eager"
              onError={() => setBannerOk(false)}
            />
            <span className="landing__banner-caption">Món mới mỗi ngày</span>
          </div>
        ) : null}
      </section>

      <section className="landing__choices" aria-labelledby="choices-title">
        <h2 className="landing__steps-title" id="choices-title">
          Bạn muốn nhận món thế nào?
        </h2>

        <div className="landing__choices-grid">
          <NavLink
            to="/menu"
            className="landing__choice"
            onClick={() => setOrderType('pickup_now')}
          >
            <span className="landing__choice-icon" aria-hidden="true">
              <Store />
            </span>
            <span className="landing__choice-text">
              <span className="landing__choice-title">Lấy ngay tại quán</span>
              <span className="landing__choice-desc">Đặt xong ghé lấy, không cần chờ</span>
            </span>
          </NavLink>

          <NavLink
            to="/login"
            className="landing__choice"
            onClick={() => setOrderType('pickup_scheduled')}
          >
            <span className="landing__choice-icon" aria-hidden="true">
              <CalendarClock />
            </span>
            <span className="landing__choice-text">
              <span className="landing__choice-title">Hẹn giờ lấy</span>
              <span className="landing__choice-desc">Chọn thời gian, quán chuẩn bị sẵn</span>
            </span>
          </NavLink>

          <NavLink
            to="/login"
            className="landing__choice"
            onClick={() => setOrderType('delivery')}
          >
            <span className="landing__choice-icon" aria-hidden="true">
              <ShoppingBag />
            </span>
            <span className="landing__choice-text">
              <span className="landing__choice-title">Giao tận nơi</span>
              <span className="landing__choice-desc">Quán báo phí ship trước khi nhận</span>
            </span>
          </NavLink>
        </div>
      </section>

      <section className="landing__steps" aria-labelledby="steps-title">
        <h2 className="landing__steps-title" id="steps-title">
          Cách đặt món
        </h2>
        <ol className="landing__steps-list">
          <li className="landing__step">
            <span className="landing__step-num" aria-hidden="true">
              1
            </span>
            <div>
              <p className="landing__step-title">Chọn món</p>
              <p className="landing__step-desc">Tuỳ chỉnh size và ghi chú cho từng món.</p>
            </div>
          </li>
          <li className="landing__step">
            <span className="landing__step-num" aria-hidden="true">
              2
            </span>
            <div>
              <p className="landing__step-title">Gửi đơn</p>
              <p className="landing__step-desc">Chọn loại đơn, thanh toán, xác nhận.</p>
            </div>
          </li>
          <li className="landing__step">
            <span className="landing__step-num" aria-hidden="true">
              3
            </span>
            <div>
              <p className="landing__step-title">Nhận món</p>
              <p className="landing__step-desc">Theo dõi trạng thái đơn theo thời gian thực.</p>
            </div>
          </li>
        </ol>
      </section>

      <section className="landing__footer-cta" aria-labelledby="cta-title">
        <h2 className="landing__footer-cta-title" id="cta-title">
          Hôm nay ăn gì?
        </h2>
        <p className="landing__footer-cta-desc">
          Xem thực đơn đầy đủ và đặt món trong vài cú chạm.
        </p>
        <Button asChild size="lg">
          <NavLink to="/menu">Đặt món ngay</NavLink>
        </Button>
      </section>
    </div>
  )
}
