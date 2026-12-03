import { useMemo, useState, type CSSProperties } from 'react'
import { Sheet } from '../components/Sheet'
import { Icon } from '../components/Icon'
import { Segmented } from '../components/ui'
import { useToast } from '../components/Toast'
import { useLedger } from '../store'
import type { Payment, Tx, TxType } from '../types'
import {
  cn,
  fmtMoney,
  monthDayLabel,
  parseYuan,
  PAYMENT_LABELS,
  PAYMENT_OPTIONS,
  todayStr,
} from '../utils'

function amountToInput(cents: number): string {
  return (cents / 100).toFixed(2).replace(/\.?0+$/, '')
}

function displayAmount(raw: string): string {
  if (!raw) return '0.00'
  const [intPart, decPart] = raw.split('.')
  const cleaned = intPart.replace(/^0+(?=\d)/, '') || '0'
  const grouped = cleaned.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  if (raw.endsWith('.')) return `${grouped}.`
  return decPart !== undefined ? `${grouped}.${decPart}` : grouped
}

export function EntryScreen({
  initial,
  presetDate,
  onClose,
}: {
  initial?: Tx
  presetDate?: string
  onClose: () => void
}) {
  const { categories, settings, addTx, updateTx, setDeleted, updateSettings } = useLedger()
  const toast = useToast()
  const today = todayStr()

  const initialType: TxType = initial?.type ?? 'expense'
  const visibleFor = (type: TxType) =>
    categories
      .filter((category) => category.type === type && !category.hidden)
      .sort((a, b) => a.sort - b.sort)

  const defaultCategoryId = (type: TxType) => {
    const preferred =
      type === 'expense' ? settings.lastCategoryExpense : settings.lastCategoryIncome
    const list = visibleFor(type)
    return list.find((category) => category.id === preferred)?.id ?? list[0]?.id ?? ''
  }

  const [type, setType] = useState<TxType>(initialType)
  const [amount, setAmount] = useState(
    initial ? amountToInput(initial.amount) : '',
  )
  const [categoryId, setCategoryId] = useState(
    initial?.categoryId ?? defaultCategoryId(initialType),
  )
  const [note, setNote] = useState(initial?.note ?? '')
  const [date, setDate] = useState(initial?.date ?? presetDate ?? today)
  const [payment, setPayment] = useState<Payment>(initial?.payment ?? settings.lastPayment)
  const [expanded, setExpanded] = useState(false)
  const [payOpen, setPayOpen] = useState(false)
  const [saving, setSaving] = useState(false)

  const visible = useMemo(() => visibleFor(type), [categories, type])
  const selected = categories.find((category) => category.id === categoryId)
  const base = expanded ? visible : visible.slice(0, 7)
  const shown =
    selected && !base.some((category) => category.id === selected.id)
      ? [...base, selected]
      : base

  const cents = parseYuan(amount)
  const canSave = Boolean(cents && categoryId && !saving)

  function changeType(next: TxType) {
    if (next === type) return
    setType(next)
    setCategoryId(defaultCategoryId(next))
  }

  function pressKey(key: string) {
    if (key === 'back') {
      setAmount((prev) => prev.slice(0, -1))
      return
    }
    if (key === '.') {
      setAmount((prev) => (prev.includes('.') ? prev : `${prev || '0'}.`))
      return
    }
    setAmount((prev) => {
      if (prev.includes('.') && (prev.split('.')[1]?.length ?? 0) >= 2) return prev
      const next = prev === '0' ? key : prev + key
      const [intPart] = next.split('.')
      if ((intPart?.length ?? 0) > 7) return prev
      return next
    })
  }

  async function handleSave() {
    const value = parseYuan(amount)
    if (!value || !categoryId || saving) return
    setSaving(true)
    const payload = {
      type,
      amount: value,
      categoryId,
      note: note.trim().slice(0, 50),
      date,
      payment,
    }
    try {
      const nextSettings = {
        lastCategoryExpense:
          type === 'expense' ? categoryId : settings.lastCategoryExpense,
        lastCategoryIncome:
          type === 'income' ? categoryId : settings.lastCategoryIncome,
        lastPayment: payment,
      }
      if (initial) {
        await updateTx(initial.id, payload)
        await updateSettings(nextSettings)
        toast('已保存修改')
      } else {
        const created = await addTx(payload)
        await updateSettings(nextSettings)
        toast(`已记录 ${fmtMoney(value)}`, {
          label: '撤销',
          onClick: () => {
            void setDeleted(created.id, true)
          },
        })
      }
      onClose()
    } catch {
      toast('保存失败，请检查浏览器存储空间')
      setSaving(false)
    }
  }

  return (
    <div className="entry-layer">
      <div className="entry">
        <header className="entry-head">
          <button type="button" className="icon-btn" onClick={onClose} aria-label="关闭">
            <Icon name="close" size={22} />
          </button>
          <h1>{initial ? '编辑账单' : '记一笔'}</h1>
          <span className="entry-head-spacer" aria-hidden="true" />
        </header>

        <div className="entry-scroll">
          <Segmented<TxType>
            label="账单类型"
            value={type}
            onChange={changeType}
            options={[
              { value: 'expense', label: '支出' },
              { value: 'income', label: '收入' },
            ]}
          />

          <div className="amount-display" aria-live="polite">
            <span className="amount-currency">¥</span>
            <span
              className={cn(
                'amount-value',
                amount.replace(/\D/g, '').length > 7 && 'is-long',
              )}
            >
              {displayAmount(amount)}
            </span>
          </div>

          <div className="entry-meta">
            <label className="meta-chip date-chip">
              <Icon name="calendar" size={15} />
              <span>{date === today ? '今天' : monthDayLabel(date)}</span>
              <input
                type="date"
                value={date}
                max={today}
                aria-label="账单日期"
                onChange={(event) => {
                  if (event.target.value) setDate(event.target.value)
                }}
              />
            </label>
            <button
              type="button"
              className="meta-chip"
              onClick={() => setPayOpen(true)}
            >
              <Icon name="wallet" size={15} />
              <span>{PAYMENT_LABELS[payment]}</span>
            </button>
            <input
              type="text"
              className="note-input"
              value={note}
              maxLength={50}
              placeholder="备注（选填）"
              aria-label="备注"
              onChange={(event) => setNote(event.target.value)}
            />
          </div>

          <div className="cat-grid" role="group" aria-label="选择分类">
            {shown.map((category) => (
              <button
                key={category.id}
                type="button"
                className={cn('cat-tile', category.id === categoryId && 'is-active')}
                style={{ '--cat': category.color } as CSSProperties}
                aria-pressed={category.id === categoryId}
                onClick={() => setCategoryId(category.id)}
              >
                <span className="cat-icon">
                  <Icon name={category.icon} size={20} />
                </span>
                <span className="cat-label">{category.name}</span>
              </button>
            ))}
            {(expanded || visible.length > 7) && (
              <button
                type="button"
                className="cat-tile cat-more"
                onClick={() => setExpanded((value) => !value)}
              >
                <span className="cat-icon">
                  <Icon name={expanded ? 'chevronDown' : 'dots'} size={20} />
                </span>
                <span className="cat-label">{expanded ? '收起' : '更多'}</span>
              </button>
            )}
          </div>
        </div>

        <div className="keypad">
          {['7', '8', '9'].map((key) => (
            <button key={key} type="button" className="key" onClick={() => pressKey(key)}>
              {key}
            </button>
          ))}
          <button
            type="button"
            className="key key-tool"
            onClick={() => pressKey('back')}
            aria-label="删除一位"
          >
            <Icon name="back" size={22} />
          </button>
          {['4', '5', '6'].map((key) => (
            <button key={key} type="button" className="key" onClick={() => pressKey(key)}>
              {key}
            </button>
          ))}
          {['1', '2', '3'].map((key) => (
            <button key={key} type="button" className="key" onClick={() => pressKey(key)}>
              {key}
            </button>
          ))}
          <button type="button" className="key" onClick={() => pressKey('.')}>
            .
          </button>
          <button
            type="button"
            className="key key-zero"
            onClick={() => pressKey('0')}
          >
            0
          </button>
          <button
            type="button"
            className="key key-save"
            disabled={!canSave}
            onClick={handleSave}
          >
            <Icon name="check" size={20} />
            <span>{saving ? '保存中' : '保存'}</span>
          </button>
        </div>
      </div>

      <Sheet open={payOpen} onClose={() => setPayOpen(false)} title="支付方式">
        <div className="option-list">
          {PAYMENT_OPTIONS.map((option) => (
            <button
              key={option}
              type="button"
              className={cn('option-row', payment === option && 'is-active')}
              onClick={() => {
                setPayment(option)
                setPayOpen(false)
              }}
            >
              <span>{PAYMENT_LABELS[option]}</span>
              {payment === option && <Icon name="check" size={18} />}
            </button>
          ))}
        </div>
      </Sheet>
    </div>
  )
}
