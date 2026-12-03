import { useMemo, useState } from 'react'
import { Donut, TrendBars, type DonutItem, type TrendPoint } from '../components/charts'
import { Icon } from '../components/Icon'
import { Segmented } from '../components/ui'
import { useLedger } from '../store'
import {
  addDays,
  addMonths,
  categoryById,
  cn,
  currentMonth,
  dateStr,
  daysBetweenInclusive,
  daysInMonth,
  fmtAmount,
  fmtMoney,
  pad2,
  parseDate,
  sum,
  sumByType,
} from '../utils'

type RangeKey = 'month' | 'lastMonth' | 'quarter' | 'year'

const RANGES: Array<{ value: RangeKey; label: string }> = [
  { value: 'month', label: '本月' },
  { value: 'lastMonth', label: '上月' },
  { value: 'quarter', label: '近3月' },
  { value: 'year', label: '今年' },
]

function rangeFor(key: RangeKey): { start: string; end: string; title: string } {
  const now = new Date()
  const today = dateStr(now)
  const year = now.getFullYear()
  const month = now.getMonth() + 1
  const thisMonth = currentMonth()

  if (key === 'month') {
    return { start: `${year}-${pad2(month)}-01`, end: today, title: '本月' }
  }
  if (key === 'lastMonth') {
    const previous = addMonths(thisMonth, -1)
    return {
      start: `${previous}-01`,
      end: `${previous}-${pad2(daysInMonth(previous))}`,
      title: '上月',
    }
  }
  if (key === 'quarter') {
    const startMonth = addMonths(thisMonth, -2)
    return { start: `${startMonth}-01`, end: today, title: '近3个月' }
  }
  return { start: `${year}-01-01`, end: today, title: '今年' }
}

export function StatsScreen() {
  const { txns, categories } = useLedger()
  const [range, setRange] = useState<RangeKey>('month')
  const [selectedBar, setSelectedBar] = useState<number | null>(null)

  const active = useMemo(() => txns.filter((tx) => !tx.deletedAt), [txns])
  const { start, end, title } = rangeFor(range)

  const inRange = useMemo(
    () => active.filter((tx) => tx.date >= start && tx.date <= end),
    [active, start, end],
  )
  const expenseTx = useMemo(
    () => inRange.filter((tx) => tx.type === 'expense'),
    [inRange],
  )
  const expense = sum(expenseTx)
  const income = sumByType(inRange, 'income')
  const balance = income - expense
  const days = daysBetweenInclusive(start, end)
  const average = Math.round(expense / days)

  const comparison = useMemo(() => {
    if (range !== 'month' && range !== 'lastMonth') return { previous: 0, available: false }
    const now = new Date()
    let previousMonth: string
    let dayLimit: number
    if (range === 'month') {
      previousMonth = addMonths(currentMonth(), -1)
      dayLimit = now.getDate()
    } else {
      previousMonth = addMonths(currentMonth(), -2)
      dayLimit = daysInMonth(previousMonth)
    }
    const previous = active
      .filter(
        (tx) =>
          tx.type === 'expense' &&
          tx.date.startsWith(previousMonth) &&
          Number(tx.date.slice(8)) <= dayLimit,
      )
      .reduce((total, tx) => total + tx.amount, 0)
    return { previous, available: true }
  }, [range, active])

  const delta =
    comparison.available && comparison.previous > 0
      ? ((expense - comparison.previous) / comparison.previous) * 100
      : null

  const donutItems = useMemo(() => {
    const map = new Map<string, DonutItem>()
    for (const tx of expenseTx) {
      const category = categoryById(categories, tx.categoryId)
      const existing = map.get(category.id)
      if (existing) existing.amount += tx.amount
      else
        map.set(category.id, {
          id: category.id,
          name: category.name,
          color: category.color,
          amount: tx.amount,
        })
    }
    const sorted = Array.from(map.values()).sort((a, b) => b.amount - a.amount)
    if (sorted.length <= 6) return sorted
    const top = sorted.slice(0, 5)
    const rest = sorted.slice(5)
    const restAmount = rest.reduce((total, item) => total + item.amount, 0)
    return [
      ...top,
      { id: '__rest', name: '其余分类', color: '#9AA49A', amount: restAmount },
    ]
  }, [expenseTx, categories])

  const trendPoints = useMemo<TrendPoint[]>(() => {
    if (range === 'month' || range === 'lastMonth') {
      const startDate = parseDate(start)
      const endDate = parseDate(end)
      const total =
        Math.round((endDate.getTime() - startDate.getTime()) / 86400000) + 1
      return Array.from({ length: total }, (_, index) => {
        const day = addDays(start, index)
        const value = expenseTx
          .filter((tx) => tx.date === day)
          .reduce((totalAmount, tx) => totalAmount + tx.amount, 0)
        return { key: day, label: `${parseDate(day).getDate()}日`, value }
      })
    }

    const [startYear, startMonth] = start.split('-').map(Number)
    const [endYear, endMonth] = end.split('-').map(Number)
    const points: TrendPoint[] = []
    let year = startYear
    let month = startMonth
    while (year < endYear || (year === endYear && month <= endMonth)) {
      const key = `${year}-${pad2(month)}`
      const value = expenseTx
        .filter((tx) => tx.date.startsWith(key))
        .reduce((totalAmount, tx) => totalAmount + tx.amount, 0)
      points.push({ key, label: `${month}月`, value })
      month += 1
      if (month > 12) {
        month = 1
        year += 1
      }
    }
    return points
  }, [range, start, end, expenseTx])

  const selectedPoint =
    selectedBar !== null ? trendPoints[selectedBar] ?? null : null

  function changeRange(next: RangeKey) {
    setRange(next)
    setSelectedBar(null)
  }

  return (
    <div className="screen-inner stats">
      <header className="stats-head">
        <div>
          <h1>统计</h1>
          <span>看懂钱花在哪了</span>
        </div>
        <span className="stats-chip">{title}</span>
      </header>

      <Segmented<RangeKey>
        label="统计范围"
        value={range}
        onChange={changeRange}
        options={RANGES}
      />

      <section className="stats-hero">
        <span className="stats-kicker">{title}支出</span>
        <div className="stats-amount">
          <span>¥</span>
          {fmtAmount(expense)}
        </div>

        {delta !== null ? (
          <div className={cn('stats-delta', delta > 0 ? 'is-up' : 'is-down')}>
            <Icon name={delta > 0 ? 'arrowUp' : 'arrowDown'} size={14} />
            <span>较上期 {Math.abs(delta).toFixed(1)}%</span>
          </div>
        ) : comparison.available ? (
          <div className="stats-delta is-muted">上期无支出</div>
        ) : null}

        <div className="stats-grid">
          <div>
            <span>收入</span>
            <strong className="text-jade">+{fmtMoney(income)}</strong>
          </div>
          <div>
            <span>结余</span>
            <strong className={balance >= 0 ? '' : 'text-danger'}>
              {fmtMoney(Math.abs(balance))}
            </strong>
          </div>
          <div>
            <span>日均支出</span>
            <strong>{fmtMoney(average)}</strong>
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <h2>花在哪了</h2>
          <span>按分类</span>
        </div>

        {expense === 0 ? (
          <p className="panel-empty">这段时间还没有支出记录。</p>
        ) : (
          <div className="donut-block">
            <Donut items={donutItems} total={expense} />
            <div className="legend">
              {donutItems.map((item) => {
                const percent = (item.amount / expense) * 100
                return (
                  <div className="legend-row" key={item.id}>
                    <i className="legend-dot" style={{ background: item.color }} />
                    <span className="legend-name">{item.name}</span>
                    <span className="legend-pct">
                      {percent >= 10 ? percent.toFixed(0) : percent.toFixed(1)}%
                    </span>
                    <span className="legend-amount">{fmtMoney(item.amount)}</span>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </section>

      <section className="panel">
        <div className="panel-head">
          <h2>支出趋势</h2>
          <span>{selectedPoint ? selectedPoint.label : '按日汇总'}</span>
        </div>
        {expense === 0 ? (
          <p className="panel-empty">有账单后，这里会出现每日支出走势。</p>
        ) : (
          <>
            <div className="trend-note">
              {selectedPoint
                ? `${selectedPoint.label} 支出 ${fmtMoney(selectedPoint.value)}`
                : `日均支出 ${fmtMoney(average)}`}
            </div>
            <TrendBars
              points={trendPoints}
              selected={selectedBar}
              onSelect={(index) =>
                setSelectedBar((current) => (current === index ? null : index))
              }
            />
          </>
        )}
      </section>
    </div>
  )
}
