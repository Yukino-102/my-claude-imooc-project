import { useMemo, useState } from 'react'
import { useAuth } from '../auth'
import { Icon } from '../components/Icon'
import { Sheet } from '../components/Sheet'
import { useToast } from '../components/Toast'
import { PageHeader } from '../components/ui'
import { useLedger } from '../store'
import type { Backup } from '../types'
import { dateStr, downloadFile } from '../utils'

function formatStamp(value: number | null): string {
  if (!value) return '—'
  const date = new Date(value)
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日 ${String(
    date.getHours(),
  ).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

export function AccountScreen({ onBack }: { onBack: () => void }) {
  const { user, changePassword, logout, deleteAccount } = useAuth()
  const { txns, makeBackup } = useLedger()
  const toast = useToast()

  const [passwordOpen, setPasswordOpen] = useState(false)
  const [oldPassword, setOldPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [passwordError, setPasswordError] = useState('')
  const [passwordBusy, setPasswordBusy] = useState(false)

  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deletePassword, setDeletePassword] = useState('')
  const [deleteText, setDeleteText] = useState('')
  const [deleteError, setDeleteError] = useState('')
  const [deleteBusy, setDeleteBusy] = useState(false)

  const activeCount = useMemo(
    () => txns.filter((tx) => !tx.deletedAt).length,
    [txns],
  )

  if (!user) return null

  function resetPasswordForm() {
    setOldPassword('')
    setNewPassword('')
    setConfirmPassword('')
    setPasswordError('')
  }

  async function savePassword() {
    setPasswordError('')
    if (!oldPassword) {
      setPasswordError('请输入旧密码')
      return
    }
    if (newPassword.length < 8 || newPassword.length > 20) {
      setPasswordError('新密码需为 8–20 位，且同时包含字母和数字')
      return
    }
    if (!/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      setPasswordError('新密码需为 8–20 位，且同时包含字母和数字')
      return
    }
    if (/\s/.test(newPassword)) {
      setPasswordError('新密码不能包含空格')
      return
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('两次输入的新密码不一致')
      return
    }

    setPasswordBusy(true)
    try {
      await changePassword(oldPassword, newPassword)
      setPasswordOpen(false)
      resetPasswordForm()
      toast('密码已修改')
    } catch (error) {
      setPasswordError(error instanceof Error ? error.message : '修改失败，请重试')
    } finally {
      setPasswordBusy(false)
    }
  }

  async function confirmDelete() {
    if (deleteText !== '注销' || !deletePassword) return
    setDeleteError('')
    setDeleteBusy(true)
    try {
      await deleteAccount(deletePassword)
      toast('账号已注销')
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : '注销失败，请重试')
    } finally {
      setDeleteBusy(false)
    }
  }

  function exportBackup() {
    if (!user) return
    const backup: Backup = {
      ...makeBackup(),
      account: { username: user.username },
    }
    downloadFile(
      `daily-ledger-backup-${dateStr(new Date()).replace(/-/g, '')}.json`,
      JSON.stringify(backup, null, 2),
      'application/json',
    )
    toast('备份文件已导出')
  }

  return (
    <div className="subpage">
      <PageHeader title="账号与安全" onBack={onBack} />

      <div className="subpage-body account-body">
        <section className="account-hero">
          <span className="account-avatar" aria-hidden="true">
            {user.username.slice(0, 1).toUpperCase()}
          </span>
          <div className="account-hero-main">
            <h2>{user.username}</h2>
            <p>
              <Icon name="shield" size={13} />
              本机账号 · 数据仅存本机
            </p>
          </div>
        </section>

        <section className="panel account-info">
          <div className="panel-head">
            <h2>账号信息</h2>
            <span>只在本机</span>
          </div>
          <dl className="kv">
            <div>
              <dt>注册时间</dt>
              <dd>{formatStamp(user.createdAt)}</dd>
            </div>
            <div>
              <dt>上次登录</dt>
              <dd>{formatStamp(user.lastLoginAt)}</dd>
            </div>
            <div>
              <dt>账单数量</dt>
              <dd>{activeCount} 笔</dd>
            </div>
          </dl>
        </section>

        <section className="settings-group" aria-label="账号操作">
          <button
            type="button"
            className="setting-row"
            onClick={() => {
              resetPasswordForm()
              setPasswordOpen(true)
            }}
          >
            <span className="setting-icon">
              <Icon name="lock" size={19} />
            </span>
            <span className="setting-main">
              <span className="setting-title">修改密码</span>
              <span className="setting-sub">修改后其他标签页需要重新登录</span>
            </span>
            <Icon name="chevronRight" size={16} className="setting-chevron" />
          </button>

          <button type="button" className="setting-row" onClick={logout}>
            <span className="setting-icon">
              <Icon name="logout" size={19} />
            </span>
            <span className="setting-main">
              <span className="setting-title">退出登录</span>
              <span className="setting-sub">退出后可登录其他本机账号，数据不会删除</span>
            </span>
            <Icon name="chevronRight" size={16} className="setting-chevron" />
          </button>
        </section>

        <section className="settings-group" aria-label="危险操作">
          <button
            type="button"
            className="setting-row account-danger-row"
            onClick={() => {
              setDeletePassword('')
              setDeleteText('')
              setDeleteError('')
              setDeleteOpen(true)
            }}
          >
            <span className="setting-icon account-danger-icon">
              <Icon name="trash" size={19} />
            </span>
            <span className="setting-main">
              <span className="setting-title">注销账号</span>
              <span className="setting-sub">删除当前账号与全部账单，无法恢复</span>
            </span>
            <Icon name="chevronRight" size={16} className="setting-chevron" />
          </button>
        </section>

        <p className="hint">
          账号与账单只保存在当前浏览器。清理浏览器数据、换设备或使用无痕模式前，请先导出备份。
        </p>
      </div>

      <Sheet
        open={passwordOpen}
        onClose={() => setPasswordOpen(false)}
        title="修改密码"
        subtitle="修改成功后，其他标签页的登录状态会失效。"
      >
        <label className="field">
          <span>旧密码</span>
          <input
            type="password"
            autoComplete="current-password"
            value={oldPassword}
            placeholder="请输入当前密码"
            onChange={(event) => setOldPassword(event.target.value)}
          />
        </label>
        <label className="field">
          <span>新密码</span>
          <input
            type="password"
            autoComplete="new-password"
            value={newPassword}
            placeholder="8–20 位，含字母和数字"
            onChange={(event) => setNewPassword(event.target.value)}
          />
        </label>
        <label className="field">
          <span>确认新密码</span>
          <input
            type="password"
            autoComplete="new-password"
            value={confirmPassword}
            placeholder="再输入一次新密码"
            onChange={(event) => setConfirmPassword(event.target.value)}
          />
        </label>

        {passwordError && <p className="form-error">{passwordError}</p>}

        <button
          type="button"
          className="btn primary wide"
          disabled={passwordBusy}
          onClick={() => void savePassword()}
        >
          {passwordBusy ? '保存中…' : '保存新密码'}
        </button>
      </Sheet>

      <Sheet
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="注销账号？"
        subtitle="该账号及本机全部账单会被永久删除，无法恢复。"
      >
        <button type="button" className="btn ghost wide" onClick={exportBackup}>
          <Icon name="download" size={16} />
          先导出一份备份
        </button>

        <p className="account-delete-warning">
          注销只删除当前账号，同设备其他账号不受影响。注销后该用户名可以在本机重新注册。
        </p>

        <label className="field">
          <span>输入当前密码</span>
          <input
            type="password"
            autoComplete="current-password"
            value={deletePassword}
            placeholder="当前账号密码"
            onChange={(event) => setDeletePassword(event.target.value)}
          />
        </label>
        <label className="field">
          <span>输入「注销」以确认</span>
          <input
            value={deleteText}
            placeholder="注销"
            onChange={(event) => setDeleteText(event.target.value)}
          />
        </label>

        {deleteError && <p className="form-error">{deleteError}</p>}

        <div className="sheet-actions">
          <button type="button" className="btn ghost" onClick={() => setDeleteOpen(false)}>
            取消
          </button>
          <button
            type="button"
            className="btn danger"
            disabled={deleteBusy || deleteText !== '注销' || !deletePassword}
            onClick={() => void confirmDelete()}
          >
            {deleteBusy ? '注销中…' : '注销账号'}
          </button>
        </div>
      </Sheet>
    </div>
  )
}
