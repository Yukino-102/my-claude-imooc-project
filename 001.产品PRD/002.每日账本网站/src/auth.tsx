import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { clearStorageNamespace } from './db'
import { PASSWORD_ITERATIONS, hashPassword, verifyPassword } from './password'
import { uid } from './utils'

export interface AuthUser {
  id: string
  username: string
  usernameLower: string
  passwordHash: string
  passwordSalt: string
  passwordIterations: number
  /** 该账号对应的本地账本命名空间；首个账号使用 legacy，接管 V1.0 数据 */
  storageKey: string
  createdAt: number
  lastLoginAt: number | null
}

interface AuthSession {
  userId: string
  token: string
  expiresAt: number
  remember: boolean
}

interface AuthStore {
  version: 1
  users: AuthUser[]
}

interface AuthValue {
  ready: boolean
  user: AuthUser | null
  hasUsers: boolean
  register: (username: string, password: string, remember?: boolean) => Promise<void>
  login: (username: string, password: string, remember?: boolean) => Promise<void>
  logout: () => void
  changePassword: (oldPassword: string, newPassword: string) => Promise<void>
  deleteAccount: (password: string) => Promise<void>
  verifyCurrentPassword: (password: string) => Promise<boolean>
}

const AUTH_KEY = 'daily-ledger-auth-v1'
const SESSION_KEY = 'daily-ledger-session-v1'
const SESSION_MS = 30 * 24 * 60 * 60 * 1000
const USERNAME_PATTERN = /^[A-Za-z][A-Za-z0-9_]{3,19}$/

const AuthContext = createContext<AuthValue | null>(null)

function isAuthUser(value: unknown): value is AuthUser {
  if (!value || typeof value !== 'object') return false
  const user = value as Partial<AuthUser>
  return (
    typeof user.id === 'string' &&
    typeof user.username === 'string' &&
    typeof user.usernameLower === 'string' &&
    typeof user.passwordHash === 'string' &&
    typeof user.passwordSalt === 'string' &&
    typeof user.passwordIterations === 'number' &&
    typeof user.storageKey === 'string' &&
    typeof user.createdAt === 'number'
  )
}

function readUsers(): AuthUser[] {
  try {
    const raw = localStorage.getItem(AUTH_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as Partial<AuthStore>
    if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.users)) return []
    return parsed.users.filter(isAuthUser)
  } catch {
    return []
  }
}

function writeUsers(users: AuthUser[]): void {
  const store: AuthStore = { version: 1, users }
  localStorage.setItem(AUTH_KEY, JSON.stringify(store))
}

function parseSession(raw: string | null): AuthSession | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as Partial<AuthSession>
    if (
      typeof parsed.userId !== 'string' ||
      typeof parsed.token !== 'string' ||
      typeof parsed.expiresAt !== 'number' ||
      typeof parsed.remember !== 'boolean'
    ) {
      return null
    }
    return {
      userId: parsed.userId,
      token: parsed.token,
      expiresAt: parsed.expiresAt,
      remember: parsed.remember,
    }
  } catch {
    return null
  }
}

function readSession(): AuthSession | null {
  let fromTab: AuthSession | null = null
  try {
    fromTab = parseSession(sessionStorage.getItem(SESSION_KEY))
  } catch {
    // 忽略 sessionStorage 限制
  }
  if (fromTab && fromTab.expiresAt > Date.now()) return fromTab

  try {
    const fromDevice = parseSession(localStorage.getItem(SESSION_KEY))
    if (fromDevice && fromDevice.expiresAt > Date.now()) return fromDevice
  } catch {
    // 忽略 localStorage 限制
  }
  return null
}

function clearSession(): void {
  try {
    sessionStorage.removeItem(SESSION_KEY)
  } catch {
    // 忽略
  }
  try {
    localStorage.removeItem(SESSION_KEY)
  } catch {
    // 忽略
  }
}

function writeSession(session: AuthSession): void {
  clearSession()
  const raw = JSON.stringify(session)
  if (session.remember) {
    localStorage.setItem(SESSION_KEY, raw)
  } else {
    sessionStorage.setItem(SESSION_KEY, raw)
  }
}

function createSession(userId: string, remember: boolean): AuthSession {
  return {
    userId,
    token: uid('session'),
    expiresAt: Date.now() + SESSION_MS,
    remember,
  }
}

function passwordProblem(password: string, username: string): string | null {
  if (password.length < 8 || password.length > 20) {
    return '密码需为 8–20 位，且同时包含字母和数字'
  }
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return '密码需为 8–20 位，且同时包含字母和数字'
  }
  if (/\s/.test(password)) return '密码不能包含空格'
  if (password.toLowerCase() === username.toLowerCase()) return '密码不能与用户名相同'
  return null
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false)
  const [users, setUsers] = useState<AuthUser[]>([])
  const [user, setUser] = useState<AuthUser | null>(null)
  const usersRef = useRef<AuthUser[]>([])
  const sessionRef = useRef<AuthSession | null>(null)

  const applyUsers = useCallback((next: AuthUser[]) => {
    usersRef.current = next
    setUsers(next)
  }, [])

  const expireSession = useCallback(() => {
    clearSession()
    sessionRef.current = null
    setUser(null)
  }, [])

  useEffect(() => {
    const nextUsers = readUsers()
    applyUsers(nextUsers)
    const nextSession = readSession()
    if (nextSession) {
      const owner = nextUsers.find((item) => item.id === nextSession.userId)
      if (owner) {
        sessionRef.current = nextSession
        setUser(owner)
      } else {
        clearSession()
      }
    }
    setReady(true)
  }, [applyUsers])

  const refreshFromStorage = useCallback(() => {
    const nextUsers = readUsers()
    applyUsers(nextUsers)
    const nextSession = readSession()
    if (
      !nextSession ||
      !nextUsers.some((item) => item.id === nextSession.userId)
    ) {
      expireSession()
      return
    }

    // 其他标签页切换账号 / 修改密码后，当前标签页的旧会话立即失效
    if (sessionRef.current && nextSession.token !== sessionRef.current.token) {
      expireSession()
      return
    }

    const owner = nextUsers.find((item) => item.id === nextSession.userId)
    if (!owner) {
      expireSession()
      return
    }
    sessionRef.current = nextSession
    setUser(owner)
  }, [applyUsers, expireSession])

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key && event.key !== AUTH_KEY && event.key !== SESSION_KEY) return
      refreshFromStorage()
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [refreshFromStorage])

  useEffect(() => {
    if (!user) return

    const check = () => {
      const current = readSession()
      if (
        !current ||
        !usersRef.current.some((item) => item.id === current.userId)
      ) {
        expireSession()
      }
    }
    const timer = window.setInterval(check, 60_000)
    window.addEventListener('focus', check)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', check)
    }
  }, [expireSession, user])

  const register = useCallback(
    async (rawUsername: string, password: string, remember = true) => {
      const username = rawUsername.trim()
      const usernameLower = username.toLowerCase()
      if (!USERNAME_PATTERN.test(username)) {
        throw new Error('用户名需为 4–20 位，以字母开头，可包含字母、数字和下划线')
      }
      if (usersRef.current.some((item) => item.usernameLower === usernameLower)) {
        throw new Error('该用户名已在本机使用')
      }
      const problem = passwordProblem(password, username)
      if (problem) throw new Error(problem)

      const hashed = await hashPassword(password)
      const id = uid('user')
      const storageKey = usersRef.current.length === 0 ? 'legacy' : id
      const nextUser: AuthUser = {
        id,
        username,
        usernameLower,
        passwordHash: hashed.hash,
        passwordSalt: hashed.salt,
        passwordIterations: hashed.iterations,
        storageKey,
        createdAt: Date.now(),
        lastLoginAt: Date.now(),
      }
      const nextUsers = [...usersRef.current, nextUser]
      const nextSession = createSession(id, remember)

      writeUsers(nextUsers)
      try {
        writeSession(nextSession)
      } catch (error) {
        writeUsers(usersRef.current)
        throw error
      }

      applyUsers(nextUsers)
      sessionRef.current = nextSession
      setUser(nextUser)
    },
    [applyUsers],
  )

  const login = useCallback(
    async (rawUsername: string, password: string, remember = true) => {
      const usernameLower = rawUsername.trim().toLowerCase()
      const found = usersRef.current.find(
        (item) => item.usernameLower === usernameLower,
      )
      const valid = found
        ? await verifyPassword(password, {
            hash: found.passwordHash,
            salt: found.passwordSalt,
            iterations: found.passwordIterations,
          })
        : false
      if (!found || !valid) throw new Error('用户名或密码错误')

      let nextUser: AuthUser = { ...found, lastLoginAt: Date.now() }
      if (found.passwordIterations < PASSWORD_ITERATIONS) {
        const rehashed = await hashPassword(password)
        nextUser = {
          ...nextUser,
          passwordHash: rehashed.hash,
          passwordSalt: rehashed.salt,
          passwordIterations: rehashed.iterations,
        }
      }

      const nextUsers = usersRef.current.map((item) =>
        item.id === found.id ? nextUser : item,
      )
      const nextSession = createSession(found.id, remember)
      writeUsers(nextUsers)
      try {
        writeSession(nextSession)
      } catch (error) {
        writeUsers(usersRef.current)
        throw error
      }

      applyUsers(nextUsers)
      sessionRef.current = nextSession
      setUser(nextUser)
    },
    [applyUsers],
  )

  const logout = useCallback(() => {
    expireSession()
  }, [expireSession])

  const changePassword = useCallback(
    async (oldPassword: string, newPassword: string) => {
      if (!user) throw new Error('请先登录')
      const valid = await verifyPassword(oldPassword, {
        hash: user.passwordHash,
        salt: user.passwordSalt,
        iterations: user.passwordIterations,
      })
      if (!valid) throw new Error('旧密码不正确')
      const problem = passwordProblem(newPassword, user.username)
      if (problem) throw new Error(problem)

      const hashed = await hashPassword(newPassword)
      const nextUser: AuthUser = {
        ...user,
        passwordHash: hashed.hash,
        passwordSalt: hashed.salt,
        passwordIterations: hashed.iterations,
      }
      const nextUsers = usersRef.current.map((item) =>
        item.id === user.id ? nextUser : item,
      )
      const nextSession = createSession(
        user.id,
        sessionRef.current?.remember ?? true,
      )
      writeUsers(nextUsers)
      try {
        writeSession(nextSession)
      } catch (error) {
        writeUsers(usersRef.current)
        throw error
      }

      applyUsers(nextUsers)
      sessionRef.current = nextSession
      setUser(nextUser)
    },
    [applyUsers, user],
  )

  const deleteAccount = useCallback(
    async (password: string) => {
      if (!user) throw new Error('请先登录')
      const valid = await verifyPassword(password, {
        hash: user.passwordHash,
        salt: user.passwordSalt,
        iterations: user.passwordIterations,
      })
      if (!valid) throw new Error('密码不正确')

      await clearStorageNamespace(user.storageKey)
      const nextUsers = usersRef.current.filter((item) => item.id !== user.id)
      writeUsers(nextUsers)
      clearSession()
      applyUsers(nextUsers)
      sessionRef.current = null
      setUser(null)
    },
    [applyUsers, user],
  )

  const verifyCurrentPassword = useCallback(
    async (password: string) => {
      if (!user) return false
      return verifyPassword(password, {
        hash: user.passwordHash,
        salt: user.passwordSalt,
        iterations: user.passwordIterations,
      })
    },
    [user],
  )

  const value = useMemo<AuthValue>(
    () => ({
      ready,
      user,
      hasUsers: users.length > 0,
      register,
      login,
      logout,
      changePassword,
      deleteAccount,
      verifyCurrentPassword,
    }),
    [
      ready,
      user,
      users.length,
      register,
      login,
      logout,
      changePassword,
      deleteAccount,
      verifyCurrentPassword,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth 必须在 AuthProvider 内使用')
  return context
}
