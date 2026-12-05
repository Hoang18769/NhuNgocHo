import type { ReactNode } from 'react'
import { Info } from 'lucide-react'

export function CustomerPage({
  title,
  description,
  eyebrow = 'Tài khoản khách hàng',
  children,
}: {
  title: string
  description: string
  eyebrow?: string
  children: ReactNode
}) {
  return (
    <section className="customer-feature-page" aria-labelledby="customer-page-title">
      <header className="customer-feature-page__header">
        <p className="customer-feature-page__eyebrow">{eyebrow}</p>
        <h1 id="customer-page-title">{title}</h1>
        <p>{description}</p>
      </header>
      {children}
    </section>
  )
}

export function PrototypeNotice({ children }: { children: ReactNode }) {
  return (
    <aside className="customer-prototype-note" role="note">
      <Info aria-hidden="true" />
      <p>{children}</p>
    </aside>
  )
}

export function CustomerPanel({
  title,
  description,
  action,
  children,
  className = '',
}: {
  title?: string
  description?: string
  action?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={`customer-panel ${className}`.trim()}>
      {title || description || action ? (
        <header className="customer-panel__header">
          <div>
            {title ? <h2>{title}</h2> : null}
            {description ? <p>{description}</p> : null}
          </div>
          {action}
        </header>
      ) : null}
      {children}
    </section>
  )
}

