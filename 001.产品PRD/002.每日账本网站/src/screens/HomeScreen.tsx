import { useMemo, useState } from 'react'
import { useLedger } from '../store'
import type { Tx } from '../types'
import {
  categoryById,
  fmtAmount,
  fmtMoney,
  monthOf,
  monthDayLabel,
  sumByType,
  todayStr,
  weekdayCN,
} from '../utils'
import { Icon } from '../components/Icon'
import { EmptyState } from '../components/ui'
import { TxRow } from '../components/TxRow'
import { ReminderSheet } from '../components/ReminderSheet'

export function HomeScreen({
  onAdd,
  onOpenBills,
  onOpenBudget,
  onOpenTx,
}: {
  onAdd: () => void
  onOpenBills: () => void
  onOpenBudget: () => void
  onOpenTx: (tx: Tx) => void
}) {
  const { txns, categories, budgets, settings } = useLedger()
  const [reminderOpen, setReminderOpen] = useState(false)
  const today = todayStr()
  const month = monthOf(today)

  const active = useMemo(() => txns.filter((tx) => !tx.deletedAt), [txns])
  const todayTx = useMemo(
    () =>
      active
        .filter((tx) => tx.date === today)
        .sort((a, b) => b.createdAt - a.createdAt),
    [active, today],
  )
  const monthTx = useMemo(
    () => active.filter((tx) => tx.date.startsWith(month)),
    [active, month],
  )

  const todayExpense = sumByType(todayTx, 'expense')
  const todayIncome = sumByType(todayTx, 'income')
  const monthExpense = sumByType(monthTx, 'expense')
  const monthIncome = sumByType(monthTx, 'income')

  const totalBudget = budgets.find(
    (budget) => budget.month === month && budget.categoryId === null,
  )
  const showBudget = settings.budgetEnabled && Boolean(totalBudget)
  const remaining = totalBudget ? totalBudget.amount - monthExpense : 0
  const percent = totalBudget
    ? Math.min(100, Math.round((monthExpense / totalBudget.amount) * 100))
    : 0
  const over = totalBudget ? monthExpense - totalBudget.amount : 0

  return (
    <div className="screen-inner home">
      <header className="home-head">
        <div className="brand">
          <span className="brand-seal" aria-hidden="true">
            账
          </span>
          <div className="brand-text">
            <span className="brand-name">每日账本</span>
            <span className="brand-date">
              {monthDayLabel(today)} {weekdayCN(today)}
            </span>
          </div>
        </div>
        <button
          type="button"
          className="icon-btn"
          onClick={() => setReminderOpen(true)}
          aria-label="每日提醒"
        >
          <Icon name="bell" size={21} />
          {settings.reminderEnabled && <span className="notif-dot" aria-hidden="true" />}
        </button>
      </header>

      <section className="hero">
        <span className="hero-label">今日支出</span>
        <div className="hero-amount">
          <span className="hero-currency">¥</span>
          <span>{fmtAmount(todayExpense)}</span>
        </div>
        {todayIncome > 0 && (
          <div className="hero-income">今日收入 +{fmtMoney(todayIncome)}</div>
        )}
      </section>

      <section className="month-card">
        <div className="month-row">
          <div className="month-cell">
            <span className="muted">本月支出</span>
            <strong className="month-amount">{fmtMoney(monthExpense)}</strong>
          </div>
          {showBudget && totalBudget ? (
            <div className="month-cell align-right">
              <span className="muted">{over > 0 ? '已超出' : '预算剩余'}</span>
              <strong className={over > 0 ? 'text-danger' : 'text-jade'}>
                {fmtMoney(Math.abs(over > 0 ? over : remaining))}
              </strong>
            </div>
          ) : (
            <div className="month-cell align-right">
              <span className="muted">本月收入</span>
              <strong className="text-jade">+{fmtMoney(monthIncome)}</strong>
            </div>
          )}
        </div>

        {showBudget && totalBudget ? (
          <div className="budget-line">
            <div className="budget-bar" aria-hidden="true">
              <span
                className={over > 0 ? 'is-over' : ''}
                style={{ width: `${percent}%` }}
              />
            </div>
            <span className="budget-note">
              {over > 0 ? `已超出预算 ${fmtMoney(over)}` : `已用 ${percent}%`}
            </span>
          </div>
        ) : (
          <button type="button" className="budget-cta" onClick={onOpenBudget}>
            <Icon name="target" size={15} />
            {settings.budgetEnabled ? '设置本月预算' : '开启月度预算，知道还能花多少'}
            <Icon name="chevronRight" size={14} />
          </button>
        )}
      </section>

      <section className="section">
        <div className="section-head">
          <h2>今日账单</h2>
          {todayTx.length > 0 && (
            <button type="button" className="text-btn" onClick={onOpenBills}>
              全部账单
            </button>
          )}
        </div>

        {todayTx.length === 0 ? (
          <EmptyState
            icon="receipt"
            title="今天还没有记账"
            desc="记下第一笔，今天就开始有数了。"
            action={
              <button type="button" className="btn primary" onClick={onAdd}>
                <Icon name="plus" size={17} />
                记一笔
              </button>
            }
          />
        ) : (
          <div className="ledger">
            {todayTx.map((tx) => (
              <TxRow
                key={tx.id}
                tx={tx}
                category={categoryById(categories, tx.categoryId)}
                onClick={() => onOpenTx(tx)}
              />
            ))}
          </div>
        )}
      </section>

      <ReminderSheet open={reminderOpen} onClose={() => setReminderOpen(false)} />
    </div>
  )
}
