import { useEffect, useMemo, useState } from 'react'
import { AuthProvider, useAuth } from './auth'
import { Icon } from './components/Icon'
import { TabBar } from './components/TabBar'
import { ToastProvider, useToast } from './components/Toast'
import { LedgerProvider, useLedger } from './store'
import { AboutScreen } from './screens/AboutScreen'
import { AccountScreen } from './screens/AccountScreen'
import { AuthScreen } from './screens/AuthScreen'
import { BillsScreen } from './screens/BillsScreen'
import { BudgetScreen } from './screens/BudgetScreen'
import { CategoriesScreen } from './screens/CategoriesScreen'
import { DataScreen } from './screens/DataScreen'
import { EntryScreen } from './screens/EntryScreen'
import { HomeScreen } from './screens/HomeScreen'
import { LockScreen } from './screens/LockScreen'
import { MineScreen } from './screens/MineScreen'
import { StatsScreen } from './screens/StatsScreen'
import type { EntryState, SubPage, TabKey } from './types'
import { pad2, remindedKey, todayStr, unlockedKey } from './utils'

function Splash() {
  return (
    <div className="app">
      <div className="splash">
        <span className="brand-seal is-large" aria-hidden="true">
          账
        </span>
        <p>正在翻开账本…</p>
      </div>
    </div>
  )
}

function FatalError({ message }: { message: string }) {
  return (
    <div className="app">
      <div className="fatal">
        <div className="empty-mark">
          <Icon name="info" size={26} />
        </div>
        <h2>账本打不开</h2>
        <p>{message}</p>
        <button type="button" className="btn primary" onClick={() => location.reload()}>
          重新加载
        </button>
      </div>
    </div>
  )
}

function LedgerApp() {
  const { user } = useAuth()
  const { ready, error, txns, settings } = useLedger()
  const toast = useToast()
  const [tab, setTab] = useState<TabKey>('home')
  const [sub, setSub] = useState<SubPage>(null)
  const [entry, setEntry] = useState<EntryState | null>(null)
  const [locked, setLocked] = useState(false)
  const [lockChecked, setLockChecked] = useState(false)
  const unlockKey = user ? unlockedKey(user.id) : 'dl-unlocked'
  const reminderMarkKey = user ? remindedKey(user.id) : 'dl-reminded'

  const active = useMemo(() => txns.filter((tx) => !tx.deletedAt), [txns])

  useEffect(() => {
    if (!ready) return
    let shouldLock = Boolean(settings.pinHash)
    try {
      shouldLock = shouldLock && sessionStorage.getItem(unlockKey) !== '1'
    } catch {
      // 无痕模式可能限制 sessionStorage，此时仍保持锁定
    }
    setLocked(shouldLock)
    setLockChecked(true)
    // 只在首次加载时判断，避免用户中途开启密码锁后被立刻挡住
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, unlockKey])

  useEffect(() => {
    if (!sub) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSub(null)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [sub])

  useEffect(() => {
    if (!ready || !settings.reminderEnabled) return

    const tick = () => {
      const now = new Date()
      const hhmm = `${pad2(now.getHours())}:${pad2(now.getMinutes())}`
      if (hhmm !== settings.reminderTime) return
      const today = todayStr()
      try {
        if (localStorage.getItem(reminderMarkKey) === today) return
      } catch {
        // 忽略存储限制
      }
      if (active.some((tx) => tx.date === today)) return
      try {
        localStorage.setItem(reminderMarkKey, today)
      } catch {
        // 忽略
      }
      try {
        if ('Notification' in window && Notification.permission === 'granted') {
          new Notification('每日账本', {
            body: '今天还没有记账，花 5 秒记一笔吧。',
            icon: './icon.svg',
          })
        } else {
          toast('到记账时间了，今天还没有记账')
        }
      } catch {
        toast('到记账时间了，今天还没有记账')
      }
    }

    tick()
    const timer = window.setInterval(tick, 30000)
    return () => window.clearInterval(timer)
  }, [
    ready,
    settings.reminderEnabled,
    settings.reminderTime,
    active,
    toast,
    reminderMarkKey,
  ])

  function handleUnlock() {
    try {
      sessionStorage.setItem(unlockKey, '1')
    } catch {
      // 忽略
    }
    setLocked(false)
  }

  if (!ready || !lockChecked) return <Splash />
  if (error) return <FatalError message={error} />

  return (
    <div className="app">
      <div className="app-frame">
        <main className="screen" key={tab}>
          {tab === 'home' && (
            <HomeScreen
              onAdd={() => setEntry({})}
              onOpenBills={() => setTab('bills')}
              onOpenBudget={() => setSub('budget')}
              onOpenTx={(tx) => setEntry({ tx })}
            />
          )}
          {tab === 'bills' && (
            <BillsScreen
              onEdit={(tx) => setEntry({ tx })}
              onAdd={(date) => setEntry({ date })}
            />
          )}
          {tab === 'stats' && <StatsScreen />}
          {tab === 'mine' && <MineScreen onOpenSub={(page) => setSub(page)} />}
        </main>

        <TabBar
          active={tab}
          onChange={(next) => {
            setTab(next)
            setSub(null)
          }}
        />

        <button
          type="button"
          className="fab"
          aria-label="记一笔"
          onClick={() => setEntry({})}
        >
          <Icon name="plus" size={26} />
        </button>
      </div>

      {sub && (
        <div className="subpage-layer">
          {sub === 'budget' && <BudgetScreen onBack={() => setSub(null)} />}
          {sub === 'categories' && <CategoriesScreen onBack={() => setSub(null)} />}
          {sub === 'data' && <DataScreen onBack={() => setSub(null)} />}
          {sub === 'account' && <AccountScreen onBack={() => setSub(null)} />}
          {sub === 'about' && <AboutScreen onBack={() => setSub(null)} />}
        </div>
      )}

      {entry && (
        <EntryScreen
          initial={entry.tx}
          presetDate={entry.date}
          onClose={() => setEntry(null)}
        />
      )}

      {locked && settings.pinHash && (
        <LockScreen pinHash={settings.pinHash} onUnlock={handleUnlock} />
      )}
    </div>
  )
}

function Root() {
  const { ready, user } = useAuth()

  if (!ready) return <Splash />
  if (!user) return <AuthScreen />

  return (
    <LedgerProvider key={user.storageKey} storageKey={user.storageKey}>
      <LedgerApp />
    </LedgerProvider>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <Root />
      </ToastProvider>
    </AuthProvider>
  )
}
