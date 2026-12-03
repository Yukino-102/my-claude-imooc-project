import { useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../auth'
import { Icon } from '../components/Icon'
import { Sheet } from '../components/Sheet'
import { useToast } from '../components/Toast'
import { cn } from '../utils'

type Mode = 'login' | 'register'

const USERNAME_PATTERN = /^[A-Za-z][A-Za-z0-9_]{3,19}$/

function errorMessage(error: unknown): string {
  if (error instanceof Error) {
    if (error.name === 'QuotaExceededError') {
      return '操作失败，请检查浏览器存储空间'
    }
    return error.message
  }
  return '操作失败，请稍后重试'
}

export function AuthScreen() {
  const { hasUsers, login, register } = useAuth()
  const toast = useToast()
  const [mode, setMode] = useState<Mode>(hasUsers ? 'login' : 'register')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [remember, setRemember] = useState(true)
  const [agreed, setAgreed] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [failCount, setFailCount] = useState(0)
  const [cooldownUntil, setCooldownUntil] = useState(0)
  const [now, setNow] = useState(Date.now())
  const [forgotOpen, setForgotOpen] = useState(false)

  useEffect(() => {
    if (cooldownUntil <= Date.now()) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [cooldownUntil])

  const cooldownLeft = Math.max(0, Math.ceil((cooldownUntil - now) / 1000))

  function switchMode(next: Mode) {
    setMode(next)
    setError('')
    setPassword('')
    setConfirm('')
    setAgreed(false)
    setShowPassword(false)
  }

  function startCooldown(seconds: number) {
    setCooldownUntil(Date.now() + seconds * 1000)
    setNow(Date.now())
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || cooldownLeft > 0) return
    setError('')

    const name = username.trim()
    if (!name) {
      setError('请输入用户名')
      return
    }

    if (mode === 'register') {
      if (!USERNAME_PATTERN.test(name)) {
        setError('用户名需为 4–20 位，以字母开头，可包含字母、数字和下划线')
        return
      }
      if (password.length < 8 || password.length > 20) {
        setError('密码需为 8–20 位，且同时包含字母和数字')
        return
      }
      if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
        setError('密码需为 8–20 位，且同时包含字母和数字')
        return
      }
      if (/\s/.test(password)) {
        setError('密码不能包含空格')
        return
      }
      if (password.toLowerCase() === name.toLowerCase()) {
        setError('密码不能与用户名相同')
        return
      }
      if (password !== confirm) {
        setError('两次输入的密码不一致')
        return
      }
      if (!agreed) {
        setError('请先阅读并同意用户协议和隐私政策')
        return
      }
    } else if (!password) {
      setError('请输入密码')
      return
    }

    setBusy(true)
    try {
      if (mode === 'register') {
        await register(name, password, remember)
        toast('账号已创建，欢迎开始记账')
      } else {
        await login(name, password, remember)
        setFailCount(0)
        toast('欢迎回来')
      }
    } catch (err) {
      setError(errorMessage(err))
      if (mode === 'login') {
        const next = failCount + 1
        setFailCount(next)
        if (next >= 10) startCooldown(300)
        else if (next >= 5) startCooldown(60)
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth-screen">
      <div className="auth-panel">
        <div className="auth-brand">
          <span className="brand-seal is-large" aria-hidden="true">
            账
          </span>
          <span className="auth-badge">
            <Icon name="user" size={13} />
            本机账号
          </span>
        </div>

        <h1 className="auth-title">
          {mode === 'login' ? '欢迎回来' : '创建你的账本'}
        </h1>
        <p className="auth-sub">
          {mode === 'login'
            ? '登录后继续记账，一次登录 30 天内免登录。'
            : '注册后即可开始，账号与账单都只保存在本机。'}
        </p>

        <form className="auth-form" onSubmit={(event) => void handleSubmit(event)}>
          <label className="field auth-field">
            <span>用户名</span>
            <input
              autoFocus
              autoCapitalize="none"
              autoComplete="username"
              spellCheck={false}
              value={username}
              placeholder="4–20 位，字母开头"
              onChange={(event) => setUsername(event.target.value)}
            />
          </label>

          <label className="field auth-field">
            <span>密码</span>
            <div className="auth-input-wrap">
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                value={password}
                placeholder="8–20 位，含字母和数字"
                onChange={(event) => setPassword(event.target.value)}
              />
              <button
                type="button"
                className="auth-eye"
                aria-label={showPassword ? '隐藏密码' : '显示密码'}
                onClick={() => setShowPassword((value) => !value)}
              >
                <Icon name={showPassword ? 'eyeOff' : 'eye'} size={18} />
              </button>
            </div>
          </label>

          {mode === 'register' && (
            <label className="field auth-field">
              <span>确认密码</span>
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirm}
                placeholder="再输入一次密码"
                onChange={(event) => setConfirm(event.target.value)}
              />
            </label>
          )}

          <label className="auth-check">
            <input
              type="checkbox"
              checked={remember}
              onChange={(event) => setRemember(event.target.checked)}
            />
            <span>30 天内保持登录</span>
          </label>

          {mode === 'register' && (
            <label className="auth-check auth-terms">
              <input
                type="checkbox"
                checked={agreed}
                onChange={(event) => setAgreed(event.target.checked)}
              />
              <span>我已阅读并同意《用户协议》和《隐私政策》</span>
            </label>
          )}

          {error && (
            <p className="form-error auth-error" role="alert">
              {error}
            </p>
          )}
          {cooldownLeft > 0 && (
            <p className="form-error auth-error" role="alert">
              尝试次数过多，请 {cooldownLeft} 秒后再试
            </p>
          )}

          <button
            type="submit"
            className={cn('btn primary wide auth-submit')}
            disabled={busy || cooldownLeft > 0}
          >
            {busy ? '请稍候…' : mode === 'login' ? '登 录' : '注册并登录'}
          </button>
        </form>

        <div className="auth-links">
          {mode === 'login' && (
            <button
              type="button"
              className="text-btn"
              onClick={() => setForgotOpen(true)}
            >
              忘记密码？
            </button>
          )}
          {hasUsers && (
            <button
              type="button"
              className="text-btn auth-switch"
              onClick={() => switchMode(mode === 'login' ? 'register' : 'login')}
            >
              {mode === 'login' ? '没有账号？注册' : '已有账号？去登录'}
            </button>
          )}
        </div>

        <p className="auth-note">
          <Icon name="shield" size={14} />
          账号与账单仅保存在本机，忘记密码无法找回。
        </p>
      </div>

      <Sheet
        open={forgotOpen}
        onClose={() => setForgotOpen(false)}
        title="忘记密码？"
        subtitle="本机账号没有云端找回通道。"
      >
        <p className="hint">
          密码只以加盐哈希保存在本机，无法反推出明文。若你曾导出备份，可以在清除浏览器站点数据后重新注册，再导入备份。
          该操作会删除本机全部账号与账单，请先确认其他账号已备份。
        </p>
        <div className="sheet-actions">
          <button
            type="button"
            className="btn primary wide"
            onClick={() => setForgotOpen(false)}
          >
            知道了
          </button>
        </div>
      </Sheet>
    </div>
  )
}
