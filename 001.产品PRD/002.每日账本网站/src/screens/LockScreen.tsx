import { useState } from 'react'
import { useAuth } from '../auth'
import { Icon } from '../components/Icon'
import { Sheet } from '../components/Sheet'
import { useToast } from '../components/Toast'
import { useLedger } from '../store'
import { cn, hashPin } from '../utils'

export function LockScreen({
  pinHash,
  onUnlock,
}: {
  pinHash: string
  onUnlock: () => void
}) {
  const { verifyCurrentPassword } = useAuth()
  const { updateSettings } = useLedger()
  const toast = useToast()
  const [value, setValue] = useState('')
  const [error, setError] = useState(false)
  const [shakeKey, setShakeKey] = useState(0)
  const [busy, setBusy] = useState(false)
  const [forgotOpen, setForgotOpen] = useState(false)
  const [accountPassword, setAccountPassword] = useState('')
  const [resetError, setResetError] = useState('')
  const [resetting, setResetting] = useState(false)

  async function submit(pin: string) {
    const hash = await hashPin(pin)
    if (hash === pinHash) {
      onUnlock()
      return
    }
    setError(true)
    setShakeKey((key) => key + 1)
    window.setTimeout(() => setValue(''), 200)
    window.setTimeout(() => setError(false), 1800)
  }

  function press(key: string) {
    if (busy) return
    if (key === 'back') {
      setValue((current) => current.slice(0, -1))
      setError(false)
      return
    }
    if (value.length >= 4) return
    const next = value + key
    setValue(next)
    if (next.length === 4) {
      setBusy(true)
      void submit(next).finally(() => setBusy(false))
    }
  }

  async function resetPrivacyLock() {
    if (!accountPassword) {
      setResetError('请输入账号密码')
      return
    }
    setResetting(true)
    setResetError('')
    try {
      const valid = await verifyCurrentPassword(accountPassword)
      if (!valid) {
        setResetError('账号密码不正确')
        return
      }
      await updateSettings({ pinHash: null })
      setForgotOpen(false)
      setAccountPassword('')
      toast('隐私锁已重置')
      onUnlock()
    } finally {
      setResetting(false)
    }
  }

  return (
    <div className="lock-layer">
      <div className="lock-inner">
        <div className="lock-brand">
          <span className="brand-seal is-large" aria-hidden="true">
            账
          </span>
          <h1>每日账本</h1>
          <p>输入 4 位密码</p>
        </div>

        <div className={cn('pin-dots', error && 'is-error')} key={shakeKey}>
          {[0, 1, 2, 3].map((index) => (
            <span key={index} className={value.length > index ? 'is-filled' : ''} />
          ))}
        </div>

        <p className={cn('pin-hint', error && 'is-visible')}>
          {error ? '密码不对，再试一次' : ' '}
        </p>

        <div className="pin-pad">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((key) => (
            <button key={key} type="button" onClick={() => press(key)}>
              {key}
            </button>
          ))}
          <span className="pin-blank" aria-hidden="true" />
          <button type="button" onClick={() => press('0')}>
            0
          </button>
          <button type="button" onClick={() => press('back')} aria-label="删除一位">
            <Icon name="back" size={22} />
          </button>
        </div>

        <button
          type="button"
          className="text-btn lock-forgot"
          onClick={() => {
            setAccountPassword('')
            setResetError('')
            setForgotOpen(true)
          }}
        >
          忘记隐私锁？
        </button>
      </div>

      <Sheet
        open={forgotOpen}
        onClose={() => {
          setForgotOpen(false)
          setAccountPassword('')
          setResetError('')
        }}
        title="无法解锁？"
        subtitle="隐私锁是账号登录后的二次锁。"
      >
        <p className="hint">
          隐私锁密码只保存在本机。你可以输入当前账号密码，验证通过后重置隐私锁；账单数据不会受到影响。
        </p>

        <label className="field">
          <span>账号密码</span>
          <input
            type="password"
            autoComplete="current-password"
            value={accountPassword}
            placeholder="请输入当前账号密码"
            onChange={(event) => setAccountPassword(event.target.value)}
          />
        </label>

        {resetError && <p className="form-error">{resetError}</p>}

        <div className="sheet-actions">
          <button
            type="button"
            className="btn ghost"
            onClick={() => {
              setForgotOpen(false)
              setAccountPassword('')
              setResetError('')
            }}
          >
            取消
          </button>
          <button
            type="button"
            className="btn primary"
            disabled={resetting}
            onClick={() => void resetPrivacyLock()}
          >
            {resetting ? '验证中…' : '重置隐私锁'}
          </button>
        </div>
      </Sheet>
    </div>
  )
}
