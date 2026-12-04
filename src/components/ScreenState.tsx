import type { ReactNode } from 'react'

export type ScreenStateValue = 'loading' | 'error' | 'empty' | 'success'

type ScreenStateProps = {
  state: ScreenStateValue
  /** Nội dung khi thành công. */
  children?: ReactNode
  /** Bắt buộc khi state = 'error' (quy tắc #9: lỗi phải có nút thử lại). */
  onRetry?: () => void
  errorMessage?: string
  emptyTitle?: string
  emptyDescription?: string
  emptyAction?: ReactNode
  loadingLabel?: string
  loadingContent?: ReactNode
}

/**
 * Bọc mọi màn để luôn có đủ 4 trạng thái (quy tắc cứng #9):
 * đang tải / rỗng / lỗi (có thử lại) / thành công.
 */
export function ScreenState({
  state,
  children,
  onRetry,
  errorMessage = 'Không tải được dữ liệu.',
  emptyTitle = 'Chưa có gì ở đây',
  emptyDescription,
  emptyAction,
  loadingLabel = 'Đang tải…',
  loadingContent,
}: ScreenStateProps) {
  if (state === 'loading') {
    return (
      <div className="screen-state screen-state--loading" role="status" aria-live="polite" aria-label={loadingLabel}>
        {loadingContent ?? (
          <>
            <span className="screen-state__spinner" aria-hidden="true" />
            <span>{loadingLabel}</span>
          </>
        )}
      </div>
    )
  }

  if (state === 'error') {
    return (
      <div className="screen-state screen-state--error" role="alert">
        <p>{errorMessage}</p>
        {onRetry ? (
          <button type="button" className="button button--secondary" onClick={onRetry}>
            Thử lại
          </button>
        ) : null}
      </div>
    )
  }

  if (state === 'empty') {
    return (
      <div className="screen-state screen-state--empty">
        <p className="screen-state__title">{emptyTitle}</p>
        {emptyDescription ? (
          <p className="screen-state__description">{emptyDescription}</p>
        ) : null}
        {emptyAction}
      </div>
    )
  }

  return <>{children}</>
}
