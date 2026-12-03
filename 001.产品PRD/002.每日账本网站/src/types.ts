export type TxType = 'expense' | 'income'

export type Payment = 'wechat' | 'alipay' | 'bank' | 'cash' | 'none'

export interface Tx {
  id: string
  type: TxType
  /** 金额，单位：分 */
  amount: number
  categoryId: string
  note: string
  /** YYYY-MM-DD */
  date: string
  payment: Payment
  createdAt: number
  updatedAt: number
  deletedAt: number | null
}

export type TxInput = Pick<Tx, 'type' | 'amount' | 'categoryId' | 'note' | 'date' | 'payment'>

export interface Category {
  id: string
  name: string
  type: TxType
  icon: string
  color: string
  isDefault: boolean
  hidden: boolean
  sort: number
}

export interface Budget {
  /** `${month}:${categoryId ?? 'total'}` */
  id: string
  /** YYYY-MM */
  month: string
  categoryId: string | null
  /** 单位：分 */
  amount: number
}

export interface Settings {
  budgetEnabled: boolean
  reminderEnabled: boolean
  /** HH:mm */
  reminderTime: string
  pinHash: string | null
  lastCategoryExpense: string | null
  lastCategoryIncome: string | null
  lastPayment: Payment
}

export interface Backup {
  app: 'daily-ledger'
  version: number
  exportedAt: string
  /** 导出账号标识，仅用于识别备份来源，不包含任何凭据 */
  account?: { username: string }
  transactions: Tx[]
  categories: Category[]
  budgets: Budget[]
  settings: Settings
}

export type TabKey = 'home' | 'bills' | 'stats' | 'mine'

export type SubPage = 'budget' | 'categories' | 'data' | 'account' | 'about' | null

export interface EntryState {
  tx?: Tx
  date?: string
}
