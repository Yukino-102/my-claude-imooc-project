import { useMemo, useState, type CSSProperties } from 'react'
import { Icon } from '../components/Icon'
import { Sheet } from '../components/Sheet'
import { useToast } from '../components/Toast'
import { EmptyState } from '../components/ui'
import { TxRow } from '../components/TxRow'
import { useLedger } from '../store'
import type { Payment, Tx, TxType } from '../types'
import {
  addMonths,
  categoryById,
  cn,
  currentMonth,
  dateStr,
  daysInMonth,
  fmtCompact,
  fmtMoney,
  fmtSigned,
  monthDayLabel,
  monthLabel,
  pad2,
  PAYMENT_LABELS,
  PAYMENT_OPTIONS,
  sumByType,
  todayStr,
  weekdayCN,
} from '../utils'

interface FilterState {
  type: 'all' | TxType
  categoryId: string
  payment: 'all' | Payment
  min: string
  max: string
}

const EMPTY_FILTER: FilterState = {
  type: 'all',
  categoryId: 'all',
  payment: 'all',
  min: '',
  max: '',
}

function formatTimestamp(ts: number): string {
  const date = new Date(ts)
  return `${monthDayLabel(dateStr(date))} ${pad2(date.getHours())}:${pad2(date.getMinutes())}`
}

export function BillsScreen({
  onEdit,
  onAdd,
}: {
  onEdit: (tx: Tx) => void
  onAdd: (date?: string) => void
}) {
  const { txns, categories, setDeleted } = useLedger()
  const toast = useToast()
  const today = todayStr()

  const [month, setMonth] = useState(currentMonth())
  const [view, setView] = useState<'list' | 'calendar'>('list')
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<FilterState>(EMPTY_FILTER)
  const [filterOpen, setFilterOpen] = useState(false)
  const [draftFilter, setDraftFilter] = useState<FilterState>(EMPTY_FILTER)
  const [selectedDay, setSelectedDay] = useState(today)
  const [detail, setDetail] = useState<Tx | null>(null)
  const [pendingDelete, setPendingDelete] = useState<Tx | null>(null)

  const active = useMemo(() => txns.filter((tx) => !tx.deletedAt), [txns])
  const monthTx = useMemo(
    () => active.filter((tx) => tx.date.startsWith(month)),
    [active, month],
  )

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase()
    const min = filter.min ? Number(filter.min) : null
    const max = filter.max ? Number(filter.max) : null
    return monthTx.filter((tx) => {
      if (filter.type !== 'all' && tx.type !== filter.type) return false
      if (filter.categoryId !== 'all' && tx.categoryId !== filter.categoryId) return false
      if (filter.payment !== 'all' && tx.payment !== filter.payment) return false
      if (min !== null && Number.isFinite(min) && tx.amount < Math.round(min * 100)) {
        return false
      }
      if (max !== null && Number.isFinite(max) && tx.amount > Math.round(max * 100)) {
        return false
      }
      if (keyword) {
        const category = categoryById(categories, tx.categoryId)
        const haystack = `${tx.note} ${category.name}`.toLowerCase()
        if (!haystack.includes(keyword)) return false
      }
      return true
    })
  }, [monthTx, filter, query, categories])

  const expense = sumByType(filtered, 'expense')
  const income = sumByType(filtered, 'income')
  const activeFilterCount = [
    filter.type !== 'all',
    filter.categoryId !== 'all',
    filter.payment !== 'all',
    Boolean(filter.min),
    Boolean(filter.max),
  ].filter(Boolean).length

  const groups = useMemo(() => {
    const map = new Map<string, Tx[]>()
    for (const tx of filtered) {
      const list = map.get(tx.date)
      if (list) list.push(tx)
      else map.set(tx.date, [tx])
    }
    return Array.from(map.entries())
      .sort((a, b) => (a[0] < b[0] ? 1 : -1))
      .map(([date, list]) => ({
        date,
        txs: list.sort((a, b) => b.createdAt - a.createdAt),
      }))
  }, [filtered])

  const dayExpense = useMemo(() => {
    const map = new Map<string, number>()
    for (const tx of filtered) {
      if (tx.type !== 'expense') continue
      map.set(tx.date, (map.get(tx.date) ?? 0) + tx.amount)
    }
    return map
  }, [filtered])

  const calendarDays = useMemo(() => {
    const [year, monthNumber] = month.split('-').map(Number)
    const offset = (new Date(year, monthNumber - 1, 1).getDay() + 6) % 7
    const total = daysInMonth(month)
    const cells: Array<string | null> = Array.from({ length: offset }, () => null)
    for (let day = 1; day <= total; day += 1) {
      cells.push(`${month}-${pad2(day)}`)
    }
    while (cells.length % 7 !== 0) cells.push(null)
    return cells
  }, [month])

  const selectedTx = useMemo(
    () =>
      filtered
        .filter((tx) => tx.date === selectedDay)
        .sort((a, b) => b.createdAt - a.createdAt),
    [filtered, selectedDay],
  )

  const isFiltering = Boolean(query.trim()) || activeFilterCount > 0

  function goMonth(next: string) {
    setMonth(next)
    setSelectedDay(today.startsWith(next) ? today : `${next}-01`)
    setDetail(null)
  }

  function openFilter() {
    setDraftFilter(filter)
    setFilterOpen(true)
  }

  function applyFilter() {
    setFilter(draftFilter)
    setFilterOpen(false)
  }

  function resetFilter() {
    setDraftFilter(EMPTY_FILTER)
  }

  async function confirmDelete() {
    const tx = pendingDelete
    if (!tx) return
    setPendingDelete(null)
    await setDeleted(tx.id, true)
    toast('已删除这笔账单', {
      label: '撤销',
      onClick: () => {
        void setDeleted(tx.id, false)
      },
    })
  }

  const detailCategory = detail ? categoryById(categories, detail.categoryId) : null
  const detailStyle = detailCategory
    ? ({
        '--cat': detailCategory.color,
        background: `${detailCategory.color}1c`,
        color: detailCategory.color,
      } as CSSProperties)
    : undefined
  const filterCategories =
    draftFilter.type === 'all'
      ? categories
      : categories.filter((category) => category.type === draftFilter.type)

  return (
    <div className="screen-inner bills">
      <header className="bills-head">
        <div className="month-switch">
          <button
            type="button"
            className="icon-btn"
            aria-label="上个月"
            onClick={() => goMonth(addMonths(month, -1))}
          >
            <Icon name="chevronLeft" size={20} />
          </button>
          <button
            type="button"
            className="month-label"
            onClick={() => goMonth(currentMonth())}
            aria-label="回到本月"
          >
            {monthLabel(month)}
            {month !== currentMonth() && <em>回到本月</em>}
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label="下个月"
            disabled={month >= currentMonth()}
            onClick={() => goMonth(addMonths(month, 1))}
          >
            <Icon name="chevronRight" size={20} />
          </button>
        </div>
        <div className="view-toggle" role="group" aria-label="视图切换">
          <button
            type="button"
            className={cn(view === 'list' && 'is-active')}
            aria-label="列表视图"
            aria-pressed={view === 'list'}
            onClick={() => setView('list')}
          >
            <Icon name="list" size={18} />
          </button>
          <button
            type="button"
            className={cn(view === 'calendar' && 'is-active')}
            aria-label="日历视图"
            aria-pressed={view === 'calendar'}
            onClick={() => setView('calendar')}
          >
            <Icon name="calendar" size={18} />
          </button>
        </div>
      </header>

      <div className="bill-summary">
        <div>
          <span>支出</span>
          <strong>{fmtMoney(expense)}</strong>
        </div>
        <div>
          <span>收入</span>
          <strong className="text-jade">{fmtMoney(income)}</strong>
        </div>
        <div>
          <span>结余</span>
          <strong className={income - expense >= 0 ? '' : 'text-danger'}>
            {fmtMoney(Math.abs(income - expense))}
          </strong>
        </div>
        {isFiltering && <span className="filtered-tag">筛选结果</span>}
      </div>

      <div className="toolbar">
        <label className="search-field">
          <Icon name="search" size={17} />
          <input
            value={query}
            placeholder="搜索备注或分类"
            aria-label="搜索账单"
            onChange={(event) => setQuery(event.target.value)}
          />
          {query && (
            <button
              type="button"
              aria-label="清空搜索"
              onClick={() => setQuery('')}
            >
              <Icon name="close" size={14} />
            </button>
          )}
        </label>
        <button
          type="button"
          className={cn('icon-btn tool-btn', activeFilterCount > 0 && 'has-badge')}
          aria-label="筛选"
          onClick={openFilter}
        >
          <Icon name="filter" size={19} />
          {activeFilterCount > 0 && <span className="badge">{activeFilterCount}</span>}
        </button>
      </div>

      {view === 'list' ? (
        groups.length === 0 ? (
          <EmptyState
            icon={isFiltering ? 'search' : 'receipt'}
            title={isFiltering ? '没有找到相关账单' : '这个月还没有账单'}
            desc={
              isFiltering
                ? '换个关键词，或者清除筛选条件再试试。'
                : '从记录第一笔开始，这个月就有数了。'
            }
            action={
              isFiltering ? (
                <button
                  type="button"
                  className="btn ghost"
                  onClick={() => {
                    setQuery('')
                    setFilter(EMPTY_FILTER)
                  }}
                >
                  清除筛选
                </button>
              ) : (
                <button
                  type="button"
                  className="btn primary"
                  onClick={() =>
                    onAdd(month === currentMonth() ? today : `${month}-01`)
                  }
                >
                  <Icon name="plus" size={17} />
                  记一笔
                </button>
              )
            }
          />
        ) : (
          <div className="bill-groups">
            {groups.map((group) => {
              const groupExpense = group.txs
                .filter((tx) => tx.type === 'expense')
                .reduce((total, tx) => total + tx.amount, 0)
              return (
                <section className="day-group" key={group.date}>
                  <div className="day-head">
                    <span className="day-date">
                      {monthDayLabel(group.date)}
                      <em>{weekdayCN(group.date)}</em>
                    </span>
                    {groupExpense > 0 && (
                      <span className="day-sum">支出 {fmtMoney(groupExpense)}</span>
                    )}
                  </div>
                  <div className="ledger">
                    {group.txs.map((tx) => (
                      <TxRow
                        key={tx.id}
                        tx={tx}
                        category={categoryById(categories, tx.categoryId)}
                        onClick={() => setDetail(tx)}
                      />
                    ))}
                  </div>
                </section>
              )
            })}
          </div>
        )
      ) : (
        <div className="calendar-view">
          <div className="calendar">
            <div className="cal-week">
              {['一', '二', '三', '四', '五', '六', '日'].map((day) => (
                <span key={day}>{day}</span>
              ))}
            </div>
            <div className="cal-grid">
              {calendarDays.map((day, index) => {
                if (!day) return <span key={`empty-${index}`} className="cal-cell is-empty" />
                const amount = dayExpense.get(day) ?? 0
                const future = day > today
                return (
                  <button
                    key={day}
                    type="button"
                    disabled={future}
                    className={cn(
                      'cal-cell',
                      day === selectedDay && 'is-selected',
                      day === today && 'is-today',
                      future && 'is-future',
                    )}
                    onClick={() => setSelectedDay(day)}
                    aria-label={`${monthDayLabel(day)}，${amount ? fmtMoney(amount) : '无支出'}`}
                  >
                    <span className="cal-num">{Number(day.slice(8))}</span>
                    {amount > 0 && <span className="cal-amt">{fmtCompact(amount)}</span>}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="section-head compact">
            <h2>
              {monthDayLabel(selectedDay)} {weekdayCN(selectedDay)}
            </h2>
            <button type="button" className="text-btn" onClick={() => onAdd(selectedDay)}>
              + 记一笔
            </button>
          </div>

          {selectedTx.length === 0 ? (
            <p className="cal-empty">这天没有账单</p>
          ) : (
            <div className="ledger">
              {selectedTx.map((tx) => (
                <TxRow
                  key={tx.id}
                  tx={tx}
                  category={categoryById(categories, tx.categoryId)}
                  onClick={() => setDetail(tx)}
                />
              ))}
            </div>
          )}
        </div>
      )}

      <Sheet
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title="账单详情"
      >
        {detail && detailCategory && (
          <div className="detail">
            <div className="detail-top">
              <span className="tx-icon is-big" style={detailStyle}>
                <Icon name={detailCategory.icon} size={22} />
              </span>
              <div className="detail-title">
                <strong>{detailCategory.name}</strong>
                <span>
                  {monthDayLabel(detail.date)} {weekdayCN(detail.date)}
                </span>
              </div>
              <span
                className={cn(
                  'detail-amount',
                  detail.type === 'income' && 'is-income',
                )}
              >
                {fmtSigned(detail.amount, detail.type)}
              </span>
            </div>

            <dl className="kv">
              <div>
                <dt>类型</dt>
                <dd>{detail.type === 'expense' ? '支出' : '收入'}</dd>
              </div>
              <div>
                <dt>支付方式</dt>
                <dd>{PAYMENT_LABELS[detail.payment]}</dd>
              </div>
              <div>
                <dt>备注</dt>
                <dd>{detail.note || '无'}</dd>
              </div>
              <div>
                <dt>记录时间</dt>
                <dd>{formatTimestamp(detail.createdAt)}</dd>
              </div>
            </dl>

            <div className="detail-actions">
              <button
                type="button"
                className="btn ghost"
                onClick={() => {
                  const tx = detail
                  setDetail(null)
                  onEdit(tx)
                }}
              >
                <Icon name="edit" size={17} />
                编辑
              </button>
              <button
                type="button"
                className="btn danger-ghost"
                onClick={() => {
                  const tx = detail
                  setDetail(null)
                  setPendingDelete(tx)
                }}
              >
                <Icon name="trash" size={17} />
                删除
              </button>
            </div>
          </div>
        )}
      </Sheet>

      <Sheet
        open={Boolean(pendingDelete)}
        onClose={() => setPendingDelete(null)}
        title="删除这笔账单？"
        subtitle="删除后可以立即撤销。"
      >
        <div className="sheet-actions">
          <button type="button" className="btn ghost" onClick={() => setPendingDelete(null)}>
            取消
          </button>
          <button type="button" className="btn danger" onClick={confirmDelete}>
            删除
          </button>
        </div>
      </Sheet>

      <Sheet
        open={filterOpen}
        onClose={() => setFilterOpen(false)}
        title="筛选账单"
        footer={
          <div className="sheet-actions">
            <button type="button" className="btn ghost" onClick={resetFilter}>
              重置
            </button>
            <button type="button" className="btn primary" onClick={applyFilter}>
              应用筛选
            </button>
          </div>
        }
      >
        <div className="filter-block">
          <span className="filter-label">类型</span>
          <div className="chip-wrap">
            {[
              { value: 'all', label: '全部' },
              { value: 'expense', label: '支出' },
              { value: 'income', label: '收入' },
            ].map((option) => (
              <button
                key={option.value}
                type="button"
                className={cn(
                  'chip',
                  draftFilter.type === option.value && 'is-active',
                )}
                onClick={() =>
                  setDraftFilter({
                    ...draftFilter,
                    type: option.value as 'all' | TxType,
                    categoryId: 'all',
                  })
                }
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <div className="filter-block">
          <span className="filter-label">分类</span>
          <div className="chip-wrap chip-wrap-scroll">
            <button
              type="button"
              className={cn('chip', draftFilter.categoryId === 'all' && 'is-active')}
              onClick={() => setDraftFilter({ ...draftFilter, categoryId: 'all' })}
            >
              全部
            </button>
            {filterCategories.map((category) => (
              <button
                key={category.id}
                type="button"
                className={cn(
                  'chip',
                  draftFilter.categoryId === category.id && 'is-active',
                )}
                onClick={() =>
                  setDraftFilter({ ...draftFilter, categoryId: category.id })
                }
              >
                {category.name}
              </button>
            ))}
          </div>
        </div>

        <div className="filter-block">
          <span className="filter-label">支付方式</span>
          <div className="chip-wrap">
            <button
              type="button"
              className={cn('chip', draftFilter.payment === 'all' && 'is-active')}
              onClick={() => setDraftFilter({ ...draftFilter, payment: 'all' })}
            >
              全部
            </button>
            {PAYMENT_OPTIONS.map((option) => (
              <button
                key={option}
                type="button"
                className={cn(
                  'chip',
                  draftFilter.payment === option && 'is-active',
                )}
                onClick={() => setDraftFilter({ ...draftFilter, payment: option })}
              >
                {PAYMENT_LABELS[option]}
              </button>
            ))}
          </div>
        </div>

        <div className="filter-block">
          <span className="filter-label">金额范围</span>
          <div className="range-row">
            <label>
              <input
                inputMode="decimal"
                placeholder="最低"
                value={draftFilter.min}
                onChange={(event) =>
                  setDraftFilter({ ...draftFilter, min: event.target.value })
                }
              />
              <span>元</span>
            </label>
            <span className="range-sep">至</span>
            <label>
              <input
                inputMode="decimal"
                placeholder="最高"
                value={draftFilter.max}
                onChange={(event) =>
                  setDraftFilter({ ...draftFilter, max: event.target.value })
                }
              />
              <span>元</span>
            </label>
          </div>
        </div>
      </Sheet>
    </div>
  )
}
