import { NavLink } from 'react-router-dom'
import { Button } from '@/components/ui/button'

/**
 * C-01 — Trang vào đặt (/).
 * Hero thực phẩm, các bước đặt, khuyến mãi, CTA vào menu.
 */
export function C01Entry() {
  return (
    <div className="landing">
      {/* Hero thực phẩm */}
      <section className="landing__hero" aria-labelledby="landing-title">
        <p className="landing__eyebrow">Thức ăn Hàn Quốc_authentic</p>
        <h1 className="landing__hero-title" id="landing-title">
          Như Ngọc Hồ<br />
          món Hàn, giá phải chăng
        </h1>
        <p className="landing__hero-sub">
          Gà nướng, kimbap, tteokbokki, ramyeon vàbibimbap. Đặt online, nhận
          tại quán hoặc giao tận nơi.
        </p>
        <div className="landing__hero-actions">
          <Button asChild className="w-full max-w-none">
            <NavLink to="/menu">Xem menu & đặt ngay</NavLink>
          </Button>
          <Button asChild variant="outline" className="w-full max-w-none">
            <NavLink to="/menu">Xem chương trình khuyến mãi</NavLink>
          </Button>
        </div>
      </section>

      {/* Thông báo nếu có */}
      {/* <div className="landing__notice">...</div> */}

      {/* Các bước đặt món */}
      <section className="landing__steps" aria-labelledby="steps-title">
        <p className="landing__steps-title" id="steps-title">Cách đặt món</p>
        <ol className="landing__steps-list">
          <li className="landing__step">
            <span className="landing__step-num">01</span>
            <div>
              <p className="landing__step-title">Chọn món</p>
              <p className="landing__step-desc">
                Kimbap, gà nướng, tteokbokki và nhiều món Hàn khác.
              </p>
            </div>
          </li>
          <li className="landing__step">
            <span className="landing__step-num">02</span>
            <div>
              <p className="landing__step-title">Gửi đơn</p>
              <p className="landing__step-desc">
                Tuỳ chỉnh size, số lượng, ghi chú và chọn giờ nhận.
              </p>
            </div>
          </li>
          <li className="landing__step">
            <span className="landing__step-num">03</span>
            <div>
              <p className="landing__step-title">Nhận món</p>
              <p className="landing__step-desc">
                Quán xác nhận và chuẩn bị sẵn khi bạn đến.
              </p>
            </div>
          </li>
        </ol>
      </section>

      {/* CTA cuối */}
      <section className="landing__footer-cta" aria-labelledby="cta-title">
        <h2 className="landing__footer-cta-title" id="cta-title">
          Khám phá thực đơn hôm nay
        </h2>
        <p className="landing__footer-cta-desc">
          Món Hàn nguyên bản, giao nhanh, thanh toán tiện lợi. Đặt ngay trên web.
        </p>
        <Button asChild className="w-full max-w-none">
          <NavLink to="/menu">Đặt món ngay</NavLink>
        </Button>
      </section>
    </div>
  )
}
