import { Component, type ErrorInfo, type ReactNode } from 'react'

type State = { error: Error | null }

/**
 * Chặn lỗi render của từng màn quản trị: hiện thông báo thay vì trang trắng.
 * Bọc trong layout nên header (và nút mở điều hướng) vẫn còn.
 */
export class AdminErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Màn quản trị lỗi:', error, info.componentStack)
  }

  render() {
    if (this.state.error) {
      return (
        <div className="admin-panel" role="alert">
          <p className="admin-panel__title">Màn này đang lỗi</p>
          <p className="admin-error">{this.state.error.message}</p>
          <div className="admin-actions">
            <button
              type="button"
              className="button button--secondary"
              onClick={() => this.setState({ error: null })}
            >
              Thử lại
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
