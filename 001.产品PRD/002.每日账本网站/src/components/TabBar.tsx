import type { TabKey } from '../types'
import { cn } from '../utils'
import { Icon } from './Icon'

const TABS: Array<{ key: TabKey; label: string; icon: string }> = [
  { key: 'home', label: '首页', icon: 'home' },
  { key: 'bills', label: '账单', icon: 'receipt' },
  { key: 'stats', label: '统计', icon: 'chart' },
  { key: 'mine', label: '我的', icon: 'user' },
]

export function TabBar({
  active,
  onChange,
}: {
  active: TabKey
  onChange: (tab: TabKey) => void
}) {
  return (
    <nav className="tabbar" aria-label="主导航">
      {TABS.map((tab) => (
        <button
          key={tab.key}
          type="button"
          className={cn('tab', active === tab.key && 'is-active')}
          aria-current={active === tab.key ? 'page' : undefined}
          onClick={() => onChange(tab.key)}
        >
          <Icon name={tab.icon} size={22} />
          <span>{tab.label}</span>
        </button>
      ))}
    </nav>
  )
}
