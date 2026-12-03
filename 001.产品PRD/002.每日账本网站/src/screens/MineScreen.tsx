import { useMemo, useState } from 'react'
import { useAuth } from '../auth'
import { Icon } from '../components/Icon'
import { ReminderSheet } from '../components/ReminderSheet'
import { Sheet } from '../components/Sheet'
import { useToast } from '../components/Toast'
import { useLedger } from '../store'
import {
  currentMonth,
  fmtMoney,
  hashPin,
  monthOf,
  sumByType,
  todayStr,
  unlockedKey,
} from '../utils'

type SubPageKey = 'budget' | 'categories' | 'data' | 'account' | 'about'

export function MineScreen({ onOpenSub }: { onOpenSub: (page: SubPageKey) => void }) {
  const { user } = useAuth()
  const { txns, categories, budgets, settings, updateSettings } = useLedger()
  const toast = useToast()
  const unlockKey = user ? unlockedKey(user.id) : 'dl-unlocked'
  const [reminderOpen, setReminderOpen] = useState(false)
  const [pinOpen, setPinOpen] = useState(false)
  const [pinCurrent, setPinCurrent] = useState('')
  const [pinNew, setPinNew] = useState('')
  const [pinConfirm, setPinConfirm] = useState('')
  const [pinError, setPinError] = useState('')

  const active = useMemo(() => txns.filter((tx) => !tx.deletedAt), [txns])
  const txCount = active.length
  const dayCount = new Set(active.map((tx) => tx.date)).size
  const month = monthOf(todayStr())
  const totalBudget = budgets.find(
    (budget) => budget.month === month && budget.categoryId === null,
  )
  const monthExpense = sumByType(
    active.filter((tx) => tx.date.startsWith(currentMonth())),
    'expense',
  )

  const budgetSub = !settings.budgetEnabled
    ? '未开启'
    : totalBudget
      ? `本月 ${fmtMoney(totalBudget.amount)}，已用 ${Math.round(
          (monthExpense / totalBudget.amount) * 100,
        )}%`
      : '已开启，未设置金额'

  function resetPinForm() {
    setPinCurrent('')
    setPinNew('')
    setPinConfirm('')
    setPinError('')
  }

  function openPin() {
    resetPinForm()
    setPinOpen(true)
  }

  async function savePin() {
    setPinError('')
    if (settings.pinHash) {
      const hash = await hashPin(pinCurrent)
      if (hash !== settings.pinHash) {
        setPinError('密码不正确')
        return
      }
      await updateSettings({ pinHash: null })
      sessionStorage.removeItem(unlockKey)
      setPinOpen(false)
      resetPinForm()
      toast('隐私锁已关闭')
      return
    }

    if (!/^\d{4}$/.test(pinNew)) {
      setPinError('请输入 4 位数字密码')
      return
    }
    if (pinNew !== pinConfirm) {
      setPinError('两次输入的密码不一致')
      return
    }
    const hash = await hashPin(pinNew)
    await updateSettings({ pinHash: hash })
    sessionStorage.setItem(unlockKey, '1')
    setPinOpen(false)
    resetPinForm()
    toast('隐私锁已开启')
  }

  return (
    <div className="screen-inner mine">
      <header className="mine-head">
        <div className="brand">
          <span className="brand-seal" aria-hidden="true">
            账
          </span>
          <div className="brand-text">
            <span className="brand-name">每日账本</span>
            <span className="brand-date">我的账本</span>
          </div>
        </div>
      </header>

      <button
        type="button"
        className="account-card"
        onClick={() => onOpenSub('account')}
      >
        <span className="account-avatar" aria-hidden="true">
          {(user?.username ?? '账').slice(0, 1).toUpperCase()}
        </span>
        <span className="account-card-main">
          <span className="account-card-name">{user?.username ?? '本机账号'}</span>
          <span className="account-card-sub">本机账号 · 账号与安全</span>
        </span>
        <Icon name="chevronRight" size={16} className="setting-chevron" />
      </button>

      <section className="mine-summary">
        <div>
          <strong>{txCount}</strong>
          <span>笔账单</span>
        </div>
        <div>
          <strong>{dayCount}</strong>
          <span>个记账日</span>
        </div>
        <div>
          <strong>{categories.filter((category) => !category.hidden).length}</strong>
          <span>个分类</span>
        </div>
      </section>

      <section className="settings-group" aria-label="账本设置">
        <button type="button" className="setting-row" onClick={() => onOpenSub('budget')}>
          <span className="setting-icon">
            <Icon name="target" size={19} />
          </span>
          <span className="setting-main">
            <span className="setting-title">预算管理</span>
            <span className="setting-sub">{budgetSub}</span>
          </span>
          <Icon name="chevronRight" size={16} className="setting-chevron" />
        </button>

        <button
          type="button"
          className="setting-row"
          onClick={() => onOpenSub('categories')}
        >
          <span className="setting-icon">
            <Icon name="tag" size={19} />
          </span>
          <span className="setting-main">
            <span className="setting-title">分类管理</span>
            <span className="setting-sub">
              {categories.filter((category) => category.type === 'expense').length} 个支出分类
            </span>
          </span>
          <Icon name="chevronRight" size={16} className="setting-chevron" />
        </button>

        <button type="button" className="setting-row" onClick={() => onOpenSub('data')}>
          <span className="setting-icon">
            <Icon name="database" size={19} />
          </span>
          <span className="setting-main">
            <span className="setting-title">数据管理</span>
            <span className="setting-sub">{txCount} 笔记录，仅存本机</span>
          </span>
          <Icon name="chevronRight" size={16} className="setting-chevron" />
        </button>
      </section>

      <section className="settings-group" aria-label="偏好设置">
        <button
          type="button"
          className="setting-row"
          onClick={() => setReminderOpen(true)}
        >
          <span className="setting-icon">
            <Icon name="bell" size={19} />
          </span>
          <span className="setting-main">
            <span className="setting-title">每日提醒</span>
            <span className="setting-sub">
              {settings.reminderEnabled
                ? `每天 ${settings.reminderTime}`
                : '未开启'}
            </span>
          </span>
          <Icon name="chevronRight" size={16} className="setting-chevron" />
        </button>

        <button type="button" className="setting-row" onClick={openPin}>
          <span className="setting-icon">
            <Icon name="lock" size={19} />
          </span>
          <span className="setting-main">
            <span className="setting-title">隐私锁</span>
            <span className="setting-sub">
              {settings.pinHash ? '已开启，打开时需要密码' : '未开启'}
            </span>
          </span>
          <Icon name="chevronRight" size={16} className="setting-chevron" />
        </button>
      </section>

      <section className="settings-group" aria-label="关于">
        <button type="button" className="setting-row" onClick={() => onOpenSub('about')}>
          <span className="setting-icon">
            <Icon name="info" size={19} />
          </span>
          <span className="setting-main">
            <span className="setting-title">关于每日账本</span>
            <span className="setting-sub">版本 1.0.1</span>
          </span>
          <Icon name="chevronRight" size={16} className="setting-chevron" />
        </button>
      </section>

      <p className="mine-foot">
        <Icon name="shield" size={14} />
        账号与数据只保存在这台设备，不上传服务器
      </p>

      <ReminderSheet open={reminderOpen} onClose={() => setReminderOpen(false)} />

      <Sheet
        open={pinOpen}
        onClose={() => setPinOpen(false)}
        title={settings.pinHash ? '关闭隐私锁' : '开启隐私锁'}
        subtitle={
          settings.pinHash
            ? '输入当前密码以关闭隐私锁。'
            : '设置 4 位数字密码，打开账本时需要验证。'
        }
      >
        {settings.pinHash ? (
          <label className="field">
            <span>当前密码</span>
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={pinCurrent}
              placeholder="请输入 4 位密码"
              onChange={(event) =>
                setPinCurrent(event.target.value.replace(/\D/g, '').slice(0, 4))
              }
            />
          </label>
        ) : (
          <>
            <label className="field">
              <span>新密码</span>
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={pinNew}
                placeholder="4 位数字"
                onChange={(event) =>
                  setPinNew(event.target.value.replace(/\D/g, '').slice(0, 4))
                }
              />
            </label>
            <label className="field">
              <span>确认密码</span>
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={pinConfirm}
                placeholder="再输入一次"
                onChange={(event) =>
                  setPinConfirm(event.target.value.replace(/\D/g, '').slice(0, 4))
                }
              />
            </label>
          </>
        )}

        {pinError && <p className="form-error">{pinError}</p>}

        <button type="button" className="btn primary wide" onClick={() => void savePin()}>
          {settings.pinHash ? '关闭隐私锁' : '开启隐私锁'}
        </button>
        {settings.pinHash && (
          <p className="hint">忘记密码将无法打开账本，建议先导出备份。</p>
        )}
      </Sheet>
    </div>
  )
}
