export function MenuLoadingSkeleton() {
  return (
    <div className="menu-loading" aria-hidden="true">
      <div className="menu-loading__title" />
      <div className="menu-loading__chips">
        <span /><span /><span /><span />
      </div>
      <div className="menu-loading__grid">
        {[0, 1, 2, 3, 4, 5, 6, 7].map((item) => (
          <div className="menu-loading__card" key={item}>
            <span className="menu-loading__image" />
            <span className="menu-loading__line" />
            <span className="menu-loading__line menu-loading__line--short" />
            <span className="menu-loading__button" />
          </div>
        ))}
      </div>
    </div>
  )
}
