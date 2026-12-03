import { useMemo, useRef, useState, type CSSProperties } from 'react'
import { Icon } from '../components/Icon'
import { PageHeader, Switch } from '../components/ui'
import { useToast } from '../components/Toast'
import { useLedger } from '../store'
import {
  currentMonth,
  daysInMonth,
  fmtMoney,
  monthLabel,
  parseYuan,
  sumByType,
  todayStr,
  yuanInput,
} from '../utils'

export function BudgetScreen({ onBack }: { onBack: () => void }) {
  const { budgets, categories, settings, txns, setBudget, updateSettings } = useLedger()
  const toast = useToast()
  const month = currentMonth()

  const totalBudget = budgets.find(
    (budget) => budget.month === month && budget.categoryId === null,
  )
  const [totalInput, setTotalInput] = useState(
    totalBudget ? yuanInput(totalBudget.amount) : '',
  )

  const [catInputs, setCatInputs] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {}
    for (const category of categories) {
      if (category.type !== 'expense') continue
      const budget = budgets.find(
        (item) => item.month === month && item.categoryId === category.id,
      )
      map[category.id] = budget ? yuanInput(budget.amount) : ''
    }
    return map
  })

  const active = useMemo(() => txns.filter((tx) => !tx.deletedAt), [txns])
  const monthExpense = sumByType(
    active.filter((tx) => tx.date.startsWith(month)),
    'expense',
  )
  const spentByCategory = useMemo(() => {
    const map = new Map<string, number>()
    for (const tx of active) {
      if (tx.type !== 'expense' || !tx.date.startsWith(month)) continue
      map.set(tx.categoryId, (map.get(tx.categoryId) ?? 0) + tx.amount)
    }
    return map
  }, [active, month])

  const expenseCategories = useMemo(
    () =>
      categories
        .filter((category) => category.type === 'expense')
        .sort((a, b) => a.sort - b.sort),
    [categories],
  )

  const percent = totalBudget
    ? Math.min(100, Math.round((monthExpense / totalBudget.amount) * 100))
    : 0
  const over = totalBudget ? monthExpense - totalBudget.amount : 0
  const remaining = totalBudget ? Math.max(0, totalBudget.amount - monthExpense) : 0
  const remainingDays = Math.max(
    1,
    daysInMonth(month) - Number(todayStr().slice(8)) + 1,
  )

  const totalInputRef = useRef<HTMLInputElement>(null)

  async function toggleBudget(next: boolean) {
    await updateSettings({ budgetEnabled: next })
    toast(next ? '已开启月度预算' : '已关闭月度预算')
    if (next && !totalBudget) totalInputRef.current?.focus()
  }

  async function saveTotal() {
    const raw = totalInput.trim()
    if (!raw) {
      await setBudget(month, null, 0)
      toast('已清除本月预算')
      return
    }
    const cents = parseYuan(raw)
    if (!cents) {
      toast('请输入有效的预算金额')
      return
    }
    await setBudget(month, null, cents)
    if (!settings.budgetEnabled) await updateSettings({ budgetEnabled: true })
    toast('本月预算已保存')
  }

  async function saveCategory(categoryId: string) {
    const raw = (catInputs[categoryId] ?? '').trim()
    if (!raw) {
      await setBudget(month, categoryId, 0)
      return
    }
    const cents = parseYuan(raw)
    if (!cents) {
      toast('请输入有效的金额')
      return
    }
    await setBudget(month, categoryId, cents)
  }

  return (
    <div className="subpage">
      <PageHeader title="预算管理" onBack={onBack} />
      <div className="subpage-body">
        <section className="budget-summary">
          <div className="budget-summary-top">
            <div>
              <span>本月已用</span>
              <strong>{fmtMoney(monthExpense)}</strong>
            </div>
            <div className="align-right">
              <span>{over > 0 ? '已超出' : '预算剩余'}</span>
              <strong className={over > 0 ? 'text-danger' : 'text-jade'}>
                {totalBudget
                  ? fmtMoney(over > 0 ? over : remaining)
                  : '—'}
              </strong>
            </div>
          </div>
          {totalBudget && (
            <div className="budget-bar big" aria-hidden="true">
              <span
                className={over > 0 ? 'is-over' : ''}
                style={{ width: `${percent}%` }}
              />
            </div>
          )}
          <p className="hint">
            {totalBudget
              ? over > 0
                ? `已超出本月预算 ${fmtMoney(over)}`
                : `日均可用 ${fmtMoney(
                    Math.round(remaining / remainingDays),
                  )}，本月还剩 ${remainingDays} 天`
              : `为 ${monthLabel(month)} 设置一个支出上限，首页会显示进度。`}
          </p>
        </section>

        <section className="panel">
          <div className="row-between">
            <div>
              <h2>月度总预算</h2>
              <p className="hint">每月 1 日自动重置用量</p>
            </div>
            <Switch
              checked={settings.budgetEnabled}
              onChange={(checked) => {
                void toggleBudget(checked)
              }}
              label="开启月度预算"
            />
          </div>

          <div className="budget-editor">
            <label className="money-input">
              <span>¥</span>
              <input
                ref={totalInputRef}
                inputMode="decimal"
                placeholder="0.00"
                value={totalInput}
                aria-label="月度总预算"
                onChange={(event) => setTotalInput(event.target.value)}
              />
            </label>
            <div className="preset-row">
              {['2000', '3000', '5000', '8000'].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className="chip"
                  onClick={() => setTotalInput(preset)}
                >
                  ¥{Number(preset).toLocaleString()}
                </button>
              ))}
            </div>
            <button type="button" className="btn primary wide" onClick={() => void saveTotal()}>
              <Icon name="check" size={17} />
              保存总预算
            </button>
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <h2>分类预算</h2>
            <span>选填</span>
          </div>
          <p className="hint">为某一类单独设上限，不设置则不限制。</p>

          <div className="cat-budget-list">
            {expenseCategories.map((category) => {
              const spent = spentByCategory.get(category.id) ?? 0
              const budget = budgets.find(
                (item) => item.month === month && item.categoryId === category.id,
              )
              const catPercent = budget
                ? Math.min(100, Math.round((spent / budget.amount) * 100))
                : 0
              const catOver = budget ? spent > budget.amount : false
              const iconStyle = {
                '--cat': category.color,
                background: `${category.color}1c`,
                color: category.color,
              } as CSSProperties

              return (
                <div className="cat-budget" key={category.id}>
                  <div className="cat-budget-row">
                    <span className="tx-icon" style={iconStyle}>
                      <Icon name={category.icon} size={17} />
                    </span>
                    <div className="cat-budget-main">
                      <span>{category.name}</span>
                      <span className="muted">已用 {fmtMoney(spent)}</span>
                    </div>
                    <label className="small-money">
                      <span>¥</span>
                      <input
                        inputMode="decimal"
                        placeholder="不限"
                        value={catInputs[category.id] ?? ''}
                        aria-label={`${category.name}预算`}
                        onChange={(event) =>
                          setCatInputs({
                            ...catInputs,
                            [category.id]: event.target.value,
                          })
                        }
                        onBlur={() => void saveCategory(category.id)}
                      />
                    </label>
                  </div>
                  {budget && (
                    <div className="budget-bar thin" aria-hidden="true">
                      <span
                        className={catOver ? 'is-over' : ''}
                        style={{ width: `${catPercent}%` }}
                      />
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </section>
      </div>
    </div>
  )
}
