import { cn, fmtMoney } from '../utils'

export interface DonutItem {
  id: string
  name: string
  color: string
  amount: number
}

export function Donut({ items, total }: { items: DonutItem[]; total: number }) {
  const radius = 58
  const circumference = 2 * Math.PI * radius
  const stroke = 17
  let offset = 0

  return (
    <div className="donut">
      <svg viewBox="0 0 160 160" role="img" aria-label="支出分类占比">
        <circle
          cx="80"
          cy="80"
          r={radius}
          fill="none"
          stroke="var(--line-soft)"
          strokeWidth={stroke}
        />
        {items.map((item) => {
          const fraction = total > 0 ? item.amount / total : 0
          const dash = Math.max(fraction * circumference - 3, 0.5)
          const circle = (
            <circle
              key={item.id}
              cx="80"
              cy="80"
              r={radius}
              fill="none"
              stroke={item.color}
              strokeWidth={stroke}
              strokeDasharray={`${dash} ${circumference - dash}`}
              strokeDashoffset={-offset}
              transform="rotate(-90 80 80)"
              strokeLinecap="round"
            />
          )
          offset += fraction * circumference
          return circle
        })}
      </svg>
      <div className="donut-center">
        <span>总支出</span>
        <strong>{fmtMoney(total)}</strong>
      </div>
    </div>
  )
}

export interface TrendPoint {
  key: string
  label: string
  value: number
}

export function TrendBars({
  points,
  selected,
  onSelect,
}: {
  points: TrendPoint[]
  selected: number | null
  onSelect: (index: number) => void
}) {
  const max = Math.max(1, ...points.map((point) => point.value))
  const middle = points[Math.floor((points.length - 1) / 2)]

  return (
    <div className="trend">
      <div
        className="bars"
        style={{ gridTemplateColumns: `repeat(${points.length}, minmax(0, 1fr))` }}
      >
        {points.map((point, index) => (
          <button
            key={point.key}
            type="button"
            className={cn('bar-col', selected === index && 'is-selected')}
            aria-label={`${point.label} 支出 ${fmtMoney(point.value)}`}
            onClick={() => onSelect(index)}
          >
            <span
              className="bar-fill"
              style={{
                height: point.value
                  ? `${Math.max(6, (point.value / max) * 100)}%`
                  : '3px',
              }}
            />
          </button>
        ))}
      </div>
      {points.length > 0 && (
        <div className="bar-axis">
          <span>{points[0].label}</span>
          <span>{middle?.label}</span>
          <span>{points[points.length - 1].label}</span>
        </div>
      )}
    </div>
  )
}
