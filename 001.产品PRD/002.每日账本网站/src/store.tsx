import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import {
  clearStore,
  getAll,
  getMeta,
  put,
  putMany,
  remove,
  setMeta,
  setStorageNamespace,
} from './db'
import { DEFAULT_CATEGORIES, DEFAULT_SETTINGS } from './seed'
import type { Backup, Budget, Category, Settings, Tx, TxInput } from './types'
import { uid } from './utils'

interface LedgerValue {
  ready: boolean
  error: string | null
  txns: Tx[]
  categories: Category[]
  budgets: Budget[]
  settings: Settings
  addTx: (input: TxInput) => Promise<Tx>
  updateTx: (id: string, patch: Partial<TxInput>) => Promise<void>
  setDeleted: (id: string, deleted: boolean) => Promise<void>
  updateSettings: (patch: Partial<Settings>) => Promise<void>
  addCategory: (input: Pick<Category, 'name' | 'type' | 'icon' | 'color'>) => Promise<Category>
  updateCategory: (
    id: string,
    patch: Partial<Pick<Category, 'name' | 'icon' | 'color' | 'hidden'>>,
  ) => Promise<void>
  deleteCategory: (id: string) => Promise<number>
  setBudget: (month: string, categoryId: string | null, amount: number) => Promise<void>
  makeBackup: () => Backup
  importBackup: (backup: Backup, mode: 'merge' | 'replace') => Promise<void>
  clearAllData: () => Promise<void>
  reload: () => Promise<void>
}

const LedgerContext = createContext<LedgerValue | null>(null)

function normalizeSettings(value: Partial<Settings> | undefined): Settings {
  return { ...DEFAULT_SETTINGS, ...(value ?? {}) }
}

export function LedgerProvider({
  storageKey,
  children,
}: {
  storageKey: string
  children: ReactNode
}) {
  const [ready, setReady] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [txns, setTxns] = useState<Tx[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [budgets, setBudgets] = useState<Budget[]>([])
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS)

  const reload = useCallback(async () => {
    try {
      const [nextTxns, nextCategories, nextBudgets, storedSettings] = await Promise.all([
        getAll<Tx>('transactions'),
        getAll<Category>('categories'),
        getAll<Budget>('budgets'),
        getMeta<Settings>('settings'),
      ])

      let cats = nextCategories
      if (!cats.length) {
        cats = DEFAULT_CATEGORIES
        await putMany('categories', cats)
      }

      const nextSettings = normalizeSettings(storedSettings)
      if (!storedSettings) await setMeta('settings', nextSettings)

      setTxns(nextTxns)
      setCategories(cats)
      setBudgets(nextBudgets)
      setSettings(nextSettings)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : '本地数据加载失败')
    } finally {
      setReady(true)
    }
  }, [])

  useEffect(() => {
    setStorageNamespace(storageKey)
    setReady(false)
    void reload()
  }, [reload, storageKey])

  const addTx = useCallback(async (input: TxInput) => {
    const now = Date.now()
    const tx: Tx = {
      ...input,
      id: uid('tx'),
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    }
    await put('transactions', tx)
    setTxns((prev) => [tx, ...prev])
    return tx
  }, [])

  const updateTx = useCallback(
    async (id: string, patch: Partial<TxInput>) => {
      const current = txns.find((tx) => tx.id === id)
      if (!current) return
      const next: Tx = { ...current, ...patch, updatedAt: Date.now() }
      await put('transactions', next)
      setTxns((prev) => prev.map((tx) => (tx.id === id ? next : tx)))
    },
    [txns],
  )

  const setDeleted = useCallback(
    async (id: string, deleted: boolean) => {
      const current = txns.find((tx) => tx.id === id)
      if (!current) return
      const next: Tx = {
        ...current,
        deletedAt: deleted ? Date.now() : null,
        updatedAt: Date.now(),
      }
      await put('transactions', next)
      setTxns((prev) => prev.map((tx) => (tx.id === id ? next : tx)))
    },
    [txns],
  )

  const updateSettings = useCallback(
    async (patch: Partial<Settings>) => {
      const next = { ...settings, ...patch }
      await setMeta('settings', next)
      setSettings(next)
    },
    [settings],
  )

  const addCategory = useCallback(
    async (input: Pick<Category, 'name' | 'type' | 'icon' | 'color'>) => {
      const sameType = categories.filter(
        (category) => category.type === input.type && category.name !== '其他',
      )
      const maxSort = sameType.reduce((max, category) => Math.max(max, category.sort), 0)
      const category: Category = {
        ...input,
        id: uid('cat'),
        isDefault: false,
        hidden: false,
        sort: maxSort + 1,
      }
      await put('categories', category)
      setCategories((prev) => [...prev, category])
      return category
    },
    [categories],
  )

  const updateCategory = useCallback(
    async (
      id: string,
      patch: Partial<Pick<Category, 'name' | 'icon' | 'color' | 'hidden'>>,
    ) => {
      const current = categories.find((category) => category.id === id)
      if (!current) return
      const next = { ...current, ...patch }
      await put('categories', next)
      setCategories((prev) => prev.map((category) => (category.id === id ? next : category)))
    },
    [categories],
  )

  const deleteCategory = useCallback(
    async (id: string) => {
      const category = categories.find((item) => item.id === id)
      if (!category || category.isDefault) return 0

      const sameType = categories.filter((item) => item.type === category.type)
      const fallback =
        sameType.find((item) => item.id === 'exp-other' || item.id === 'inc-other') ??
        sameType.find((item) => item.isDefault && item.name === '其他') ??
        sameType.find((item) => item.id !== id)
      const affected = txns.filter((tx) => tx.categoryId === id)

      if (fallback && affected.length) {
        const now = Date.now()
        const updated = affected.map((tx) => ({
          ...tx,
          categoryId: fallback.id,
          updatedAt: now,
        }))
        await putMany('transactions', updated)
        setTxns((prev) =>
          prev.map((tx) =>
            tx.categoryId === id ? { ...tx, categoryId: fallback.id, updatedAt: now } : tx,
          ),
        )
      }

      await remove('categories', id)
      setCategories((prev) => prev.filter((item) => item.id !== id))

      const relatedBudgets = budgets.filter((budget) => budget.categoryId === id)
      if (relatedBudgets.length) {
        for (const budget of relatedBudgets) await remove('budgets', budget.id)
        setBudgets((prev) => prev.filter((budget) => budget.categoryId !== id))
      }

      return affected.length
    },
    [categories, txns, budgets],
  )

  const setBudget = useCallback(
    async (month: string, categoryId: string | null, amount: number) => {
      const id = `${month}:${categoryId ?? 'total'}`
      if (amount <= 0) {
        await remove('budgets', id)
        setBudgets((prev) => prev.filter((budget) => budget.id !== id))
        return
      }
      const budget: Budget = { id, month, categoryId, amount }
      await put('budgets', budget)
      setBudgets((prev) => [...prev.filter((item) => item.id !== id), budget])
    },
    [],
  )

  const makeBackup = useCallback(
    (): Backup => ({
      app: 'daily-ledger',
      version: 1,
      exportedAt: new Date().toISOString(),
      transactions: txns,
      categories,
      budgets,
      settings,
    }),
    [txns, categories, budgets, settings],
  )

  const importBackup = useCallback(
    async (backup: Backup, mode: 'merge' | 'replace') => {
      if (mode === 'replace') {
        await clearStore('transactions')
        await clearStore('categories')
        await clearStore('budgets')
        await clearStore('meta')
      }

      const nextCategories = backup.categories.length ? backup.categories : DEFAULT_CATEGORIES
      await putMany('categories', nextCategories)
      await putMany('transactions', backup.transactions)
      await putMany('budgets', backup.budgets)
      await setMeta('settings', normalizeSettings(backup.settings))

      await reload()
    },
    [reload],
  )

  const clearAllData = useCallback(async () => {
    await clearStore('transactions')
    await clearStore('budgets')
    await clearStore('categories')
    await clearStore('meta')
    await putMany('categories', DEFAULT_CATEGORIES)
    await setMeta('settings', DEFAULT_SETTINGS)
    setTxns([])
    setBudgets([])
    setCategories(DEFAULT_CATEGORIES)
    setSettings(DEFAULT_SETTINGS)
  }, [])

  const value = useMemo<LedgerValue>(
    () => ({
      ready,
      error,
      txns,
      categories,
      budgets,
      settings,
      addTx,
      updateTx,
      setDeleted,
      updateSettings,
      addCategory,
      updateCategory,
      deleteCategory,
      setBudget,
      makeBackup,
      importBackup,
      clearAllData,
      reload,
    }),
    [
      ready,
      error,
      txns,
      categories,
      budgets,
      settings,
      addTx,
      updateTx,
      setDeleted,
      updateSettings,
      addCategory,
      updateCategory,
      deleteCategory,
      setBudget,
      makeBackup,
      importBackup,
      clearAllData,
      reload,
    ],
  )

  return <LedgerContext.Provider value={value}>{children}</LedgerContext.Provider>
}

export function useLedger(): LedgerValue {
  const context = useContext(LedgerContext)
  if (!context) throw new Error('useLedger 必须在 LedgerProvider 内使用')
  return context
}
