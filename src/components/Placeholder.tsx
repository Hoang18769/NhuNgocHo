import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

type PlaceholderProps = {
  /** Mã màn hình theo đặc tả, ví dụ "C-02" hoặc "A-04". */
  code: string
  title: string
  /** Tóm tắt phạm vi màn hình, lấy từ đặc tả. */
  summary: string
  /** Việc còn phải làm, để người dựng giao diện và agent bám theo. */
  todos?: string[]
}

/**
 * Khung tạm cho một màn hình chưa dựng.
 * Mục đích: giữ đúng route + ranh giới màn hình để hai luồng (giao diện và
 * backend) ghép được mà không phải sửa điều hướng.
 */
export function Placeholder({ code, title, summary, todos }: PlaceholderProps) {
  return (
    <Card className="screen-placeholder" aria-labelledby={`screen-${code}`}>
      <CardHeader>
        <span className="screen-placeholder__code">{code}</span>
        <CardTitle id={`screen-${code}`}>{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <p className="screen-placeholder__note">{summary}</p>
        {todos?.length ? (
          <ul className="screen-placeholder__note">
            {todos.map((todo) => (
              <li key={todo}>• {todo}</li>
            ))}
          </ul>
        ) : null}
      </CardContent>
    </Card>
  )
}
