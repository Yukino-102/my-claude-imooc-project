export type StoreName = 'transactions' | 'categories' | 'budgets' | 'meta'

interface MetaRow<T> {
  key: string
  value: T
}

interface LocalSnapshot {
  transactions: Record<string, unknown>
  categories: Record<string, unknown>
  budgets: Record<string, unknown>
  meta: Record<string, unknown>
}

const LEGACY_NAMESPACE = 'legacy'
const LEGACY_LOCAL_KEY = 'daily-ledger-store-v1'
const LEGACY_DB_NAME = 'daily-ledger'

let activeNamespace: string | null = null
let dbPromise: Promise<IDBDatabase> | null = null
let storageMode: 'idb' | 'local' | null = null
let memorySnapshot: LocalSnapshot | null = null
let memoryOnly = false

function localKeyFor(namespace: string | null): string {
  if (!namespace || namespace === LEGACY_NAMESPACE) return LEGACY_LOCAL_KEY
  return `${LEGACY_LOCAL_KEY}:${namespace}`
}

function dbNameFor(namespace: string | null): string {
  if (!namespace || namespace === LEGACY_NAMESPACE) return LEGACY_DB_NAME
  return `${LEGACY_DB_NAME}-${namespace}`
}

function closeDB(): void {
  if (!dbPromise) return
  const current = dbPromise
  dbPromise = null
  void current.then((db) => db.close()).catch(() => {
    // 连接已关闭或打开失败时无需处理
  })
}

/**
 * 切换当前账本命名空间。首个账号使用 legacy 命名空间，
 * 直接接管 V1.0 的本地数据，无需复制即可完成迁移。
 */
export function setStorageNamespace(namespace: string): void {
  if (namespace === activeNamespace) return
  closeDB()
  activeNamespace = namespace
  storageMode = null
  memorySnapshot = null
  memoryOnly = false
}

function emptySnapshot(): LocalSnapshot {
  return { transactions: {}, categories: {}, budgets: {}, meta: {} }
}

function readLocal(): LocalSnapshot {
  if (memoryOnly) return memorySnapshot ?? emptySnapshot()

  let raw: string | null = null
  try {
    raw = localStorage.getItem(localKeyFor(activeNamespace))
  } catch {
    memoryOnly = true
    memorySnapshot = memorySnapshot ?? emptySnapshot()
    return memorySnapshot
  }

  if (!raw) return emptySnapshot()
  try {
    const parsed = JSON.parse(raw) as Partial<LocalSnapshot>
    return {
      transactions: parsed.transactions ?? {},
      categories: parsed.categories ?? {},
      budgets: parsed.budgets ?? {},
      meta: parsed.meta ?? {},
    }
  } catch {
    return emptySnapshot()
  }
}

function writeLocal(snapshot: LocalSnapshot): void {
  memorySnapshot = snapshot
  if (memoryOnly) return
  try {
    localStorage.setItem(localKeyFor(activeNamespace), JSON.stringify(snapshot))
  } catch {
    memoryOnly = true
  }
}

export function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise

  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('当前浏览器不支持本地数据库'))
      return
    }
    let request: IDBOpenDBRequest
    try {
      request = indexedDB.open(dbNameFor(activeNamespace), 1)
    } catch (error) {
      reject(error)
      return
    }
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains('transactions')) {
        const store = db.createObjectStore('transactions', { keyPath: 'id' })
        store.createIndex('date', 'date')
      }
      if (!db.objectStoreNames.contains('categories')) {
        db.createObjectStore('categories', { keyPath: 'id' })
      }
      if (!db.objectStoreNames.contains('budgets')) {
        db.createObjectStore('budgets', { keyPath: 'id' })
      }
      if (!db.objectStoreNames.contains('meta')) {
        db.createObjectStore('meta', { keyPath: 'key' })
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('无法打开本地数据库'))
    request.onblocked = () => reject(new Error('本地数据库被其他页面占用'))
  })

  return dbPromise
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error('本地数据库超时')), ms)
    promise.then(
      (value) => {
        window.clearTimeout(timer)
        resolve(value)
      },
      (error) => {
        window.clearTimeout(timer)
        reject(error)
      },
    )
  })
}

async function getStorageMode(): Promise<'idb' | 'local'> {
  if (storageMode) return storageMode

  // 直接双击打开的 file:// 页面里，部分浏览器的 IndexedDB 会一直挂起，
  // 这类场景直接使用 localStorage，保证网页可以正常打开。
  if (typeof location !== 'undefined' && location.protocol === 'file:') {
    storageMode = 'local'
    return storageMode
  }

  try {
    await withTimeout(openDB(), 2500)
    storageMode = 'idb'
  } catch {
    storageMode = 'local'
  }
  return storageMode
}

async function readAll<T>(storeName: StoreName): Promise<T[]> {
  const db = await openDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly')
    const request = tx.objectStore(storeName).getAll()
    request.onsuccess = () => resolve(request.result as T[])
    request.onerror = () => reject(request.error ?? new Error('读取失败'))
  })
}

async function write(
  storeName: StoreName,
  action: (store: IDBObjectStore) => void,
): Promise<void> {
  const db = await openDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite')
    action(tx.objectStore(storeName))
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error('写入失败'))
    tx.onabort = () => reject(tx.error ?? new Error('写入取消'))
  })
}

export async function getAll<T>(store: StoreName): Promise<T[]> {
  const mode = await getStorageMode()
  if (mode === 'local') {
    const snapshot = readLocal()
    return Object.values(snapshot[store]) as T[]
  }
  return readAll<T>(store)
}

export async function put<T>(store: StoreName, value: T): Promise<void> {
  const mode = await getStorageMode()
  if (mode === 'local') {
    const snapshot = readLocal()
    const key =
      store === 'meta'
        ? (value as { key: string }).key
        : (value as { id: string }).id
    snapshot[store][key] = value
    writeLocal(snapshot)
    return
  }
  await write(store, (objectStore) => {
    objectStore.put(value)
  })
}

export async function putMany<T>(store: StoreName, values: T[]): Promise<void> {
  if (!values.length) return
  const mode = await getStorageMode()
  if (mode === 'local') {
    const snapshot = readLocal()
    for (const value of values) {
      const key =
        store === 'meta'
          ? (value as { key: string }).key
          : (value as { id: string }).id
      snapshot[store][key] = value
    }
    writeLocal(snapshot)
    return
  }
  await write(store, (objectStore) => {
    for (const value of values) objectStore.put(value)
  })
}

export async function remove(store: StoreName, key: string): Promise<void> {
  const mode = await getStorageMode()
  if (mode === 'local') {
    const snapshot = readLocal()
    delete snapshot[store][key]
    writeLocal(snapshot)
    return
  }
  await write(store, (objectStore) => {
    objectStore.delete(key)
  })
}

export async function clearStore(store: StoreName): Promise<void> {
  const mode = await getStorageMode()
  if (mode === 'local') {
    const snapshot = readLocal()
    snapshot[store] = {}
    writeLocal(snapshot)
    return
  }
  await write(store, (objectStore) => {
    objectStore.clear()
  })
}

export async function getMeta<T>(key: string): Promise<T | undefined> {
  const mode = await getStorageMode()
  if (mode === 'local') {
    const row = readLocal().meta[key] as MetaRow<T> | undefined
    return row?.value
  }

  const db = await openDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction('meta', 'readonly')
    const request = tx.objectStore('meta').get(key)
    request.onsuccess = () => {
      const row = request.result as MetaRow<T> | undefined
      resolve(row?.value)
    }
    request.onerror = () => reject(request.error ?? new Error('读取设置失败'))
  })
}

export async function setMeta<T>(key: string, value: T): Promise<void> {
  await put('meta', { key, value })
}

/**
 * 清空指定账号命名空间下的全部数据。
 * 用于注销账号；不会影响其他账号。
 */
export async function clearStorageNamespace(namespace: string): Promise<void> {
  try {
    localStorage.removeItem(localKeyFor(namespace))
  } catch {
    // 忽略 localStorage 限制
  }

  if (typeof indexedDB === 'undefined') return
  if (activeNamespace === namespace) closeDB()

  await new Promise<void>((resolve) => {
    let request: IDBOpenDBRequest
    try {
      request = indexedDB.open(dbNameFor(namespace), 1)
    } catch {
      resolve()
      return
    }

    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains('transactions')) {
        const store = db.createObjectStore('transactions', { keyPath: 'id' })
        store.createIndex('date', 'date')
      }
      if (!db.objectStoreNames.contains('categories')) {
        db.createObjectStore('categories', { keyPath: 'id' })
      }
      if (!db.objectStoreNames.contains('budgets')) {
        db.createObjectStore('budgets', { keyPath: 'id' })
      }
      if (!db.objectStoreNames.contains('meta')) {
        db.createObjectStore('meta', { keyPath: 'key' })
      }
    }

    request.onsuccess = () => {
      const db = request.result
      const stores = Array.from(db.objectStoreNames)
      if (!stores.length) {
        db.close()
        resolve()
        return
      }
      try {
        const tx = db.transaction(stores, 'readwrite')
        for (const store of stores) tx.objectStore(store).clear()
        tx.oncomplete = () => {
          db.close()
          resolve()
        }
        tx.onerror = () => {
          db.close()
          resolve()
        }
        tx.onabort = () => {
          db.close()
          resolve()
        }
      } catch {
        db.close()
        resolve()
      }
    }

    request.onerror = () => resolve()
    request.onblocked = () => resolve()
  })
}
