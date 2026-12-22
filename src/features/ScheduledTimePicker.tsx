const MINUTE_STEP = 1
const WEEKDAYS = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy']

type ScheduledParts = {
  year: number
  month: number
  day: number
  hour: number
  minute: number
}

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

function formatDatetimeLocal(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}T${pad2(date.getHours())}:${pad2(date.getMinutes())}`
}

function parseScheduled(value: string): ScheduledParts | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value.trim())
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const hour = Number(match[4])
  const minute = Number(match[5])
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59) return null
  const date = new Date(year, month - 1, day, hour, minute)
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day ||
    date.getHours() !== hour ||
    date.getMinutes() !== minute
  ) {
    return null
  }
  return { year, month, day, hour, minute }
}

function toScheduledValue(parts: ScheduledParts): string {
  return `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)}T${pad2(parts.hour)}:${pad2(parts.minute)}`
}

function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate()
}

function range(from: number, to: number): number[] {
  const values: number[] = []
  for (let value = from; value <= to; value += 1) values.push(value)
  return values
}

function partsFromDate(date: Date): ScheduledParts {
  return {
    year: date.getFullYear(),
    month: date.getMonth() + 1,
    day: date.getDate(),
    hour: date.getHours(),
    minute: date.getMinutes(),
  }
}

function dateOf(parts: ScheduledParts): Date {
  return new Date(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute)
}

function snapUpToStep(ms: number, stepMin: number): number {
  const date = new Date(ms)
  date.setSeconds(0, 0)
  // Mốc `ms` có giây lẻ thì phải lên phút kế tiếp, không được cắt xuống dưới mốc tối thiểu.
  if (date.getTime() < ms) date.setMinutes(date.getMinutes() + 1)
  const remainder = date.getMinutes() % stepMin
  if (remainder !== 0) date.setMinutes(date.getMinutes() + (stepMin - remainder))
  return date.getTime()
}

function snapDownToStep(ms: number, stepMin: number): number {
  const date = new Date(ms)
  date.setSeconds(0, 0)
  date.setMinutes(date.getMinutes() - (date.getMinutes() % stepMin))
  return date.getTime()
}

type Props = {
  /** Giá trị dạng `YYYY-MM-DDTHH:mm` (giờ địa phương). */
  value: string
  onChange: (value: string) => void
  /** Mốc sớm nhất được chọn (ms). */
  minMs: number
  /** Mốc muộn nhất được chọn (ms). */
  maxMs: number
  labelledBy?: string
  invalid?: boolean
}

/**
 * Chọn ngày + giờ lấy món theo tiếng Việt, định dạng 24 giờ (00–23), không phụ
 * thuộc locale trình duyệt. Các ngày/giờ trước `minMs` hoặc sau `maxMs` bị khoá
 * để khách không chọn được thời điểm đã qua hoặc ngoài phạm vi nhận hẹn.
 */
export function ScheduledTimePicker({ value, onChange, minMs, maxMs, labelledBy, invalid }: Props) {
  const safeMaxMs = Math.max(maxMs, minMs)
  const fallbackMs = snapUpToStep(minMs, MINUTE_STEP)
  const parsed = parseScheduled(value)
  const parts = parsed ?? partsFromDate(new Date(fallbackMs))
  const selectedMs = dateOf(parts).getTime()

  const startYear = new Date(minMs).getFullYear()
  const endYear = Math.max(startYear, new Date(safeMaxMs).getFullYear())
  const years = range(
    Math.min(startYear, parsed ? parts.year : startYear),
    Math.max(endYear, parsed ? parts.year : endYear),
  )
  const months = range(1, 12)
  const days = range(1, daysInMonth(parts.year, parts.month))
  const hours = range(0, 23)
  const minutes = range(0, 59).filter((minute) => minute % MINUTE_STEP === 0)

  const isDateDisabled = (year: number, month: number, day: number) => {
    const start = new Date(year, month - 1, day, 0, 0).getTime()
    const end = new Date(year, month - 1, day, 23, 59, 59, 999).getTime()
    return end < minMs || start > safeMaxMs
  }

  const isTimeDisabled = (hour: number, minute: number) => {
    const time = new Date(parts.year, parts.month - 1, parts.day, hour, minute).getTime()
    return time < minMs || time > safeMaxMs
  }

  const emit = (next: Partial<ScheduledParts>) => {
    const candidate: ScheduledParts = { ...parts, ...next }
    candidate.day = Math.min(candidate.day, daysInMonth(candidate.year, candidate.month))
    const candidateMs = dateOf(candidate).getTime()
    if (candidateMs >= minMs && candidateMs <= safeMaxMs) {
      onChange(toScheduledValue(candidate))
      return
    }
    const snapped =
      candidateMs < minMs
        ? snapUpToStep(minMs, MINUTE_STEP)
        : snapDownToStep(safeMaxMs, MINUTE_STEP)
    const bounded = Math.min(Math.max(snapped, minMs), safeMaxMs)
    onChange(formatDatetimeLocal(new Date(bounded)))
  }

  const date = dateOf(parts)
  const summary = `${WEEKDAYS[date.getDay()]}, ${pad2(parts.day)}/${pad2(parts.month)}/${parts.year} lúc ${pad2(parts.hour)}:${pad2(parts.minute)}`

  return (
    <div
      className={`checkout-datetime${invalid ? ' is-invalid' : ''}`}
      role="group"
      aria-labelledby={labelledBy}
      aria-invalid={invalid || undefined}
      lang="vi-VN"
      data-selected-ms={Number.isFinite(selectedMs) ? selectedMs : undefined}
    >
      <div className="checkout-datetime__row checkout-datetime__row--date">
        <label className="checkout-datetime__part">
          <span>Ngày</span>
          <select
            aria-label="Ngày lấy món"
            value={parts.day}
            onChange={(event) => emit({ day: Number(event.target.value) })}
          >
            {days.map((day) => (
              <option key={day} value={day} disabled={isDateDisabled(parts.year, parts.month, day)}>
                {pad2(day)}
              </option>
            ))}
          </select>
        </label>
        <label className="checkout-datetime__part">
          <span>Tháng</span>
          <select
            aria-label="Tháng lấy món"
            value={parts.month}
            onChange={(event) => emit({ month: Number(event.target.value) })}
          >
            {months.map((month) => (
              <option
                key={month}
                value={month}
                disabled={
                  new Date(parts.year, month, 0, 23, 59, 59, 999).getTime() < minMs ||
                  new Date(parts.year, month - 1, 1, 0, 0).getTime() > safeMaxMs
                }
              >
                Tháng {pad2(month)}
              </option>
            ))}
          </select>
        </label>
        <label className="checkout-datetime__part">
          <span>Năm</span>
          <select
            aria-label="Năm lấy món"
            value={parts.year}
            onChange={(event) => emit({ year: Number(event.target.value) })}
          >
            {years.map((year) => (
              <option
                key={year}
                value={year}
                disabled={
                  new Date(year, 11, 31, 23, 59, 59, 999).getTime() < minMs ||
                  new Date(year, 0, 1, 0, 0).getTime() > safeMaxMs
                }
              >
                {year}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="checkout-datetime__row checkout-datetime__row--time">
        <label className="checkout-datetime__part">
          <span>Giờ (24h)</span>
          <select
            aria-label="Giờ lấy món"
            value={parts.hour}
            onChange={(event) => emit({ hour: Number(event.target.value) })}
          >
            {hours.map((hour) => (
              <option
                key={hour}
                value={hour}
                disabled={minutes.every((minute) => isTimeDisabled(hour, minute))}
              >
                {pad2(hour)}
              </option>
            ))}
          </select>
        </label>
        <label className="checkout-datetime__part">
          <span>Phút</span>
          <select
            aria-label="Phút lấy món"
            value={parts.minute}
            onChange={(event) => emit({ minute: Number(event.target.value) })}
          >
            {minutes.map((minute) => (
              <option key={minute} value={minute} disabled={isTimeDisabled(parts.hour, minute)}>
                {pad2(minute)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="checkout-datetime__summary" aria-live="polite">{summary}</p>
    </div>
  )
}
