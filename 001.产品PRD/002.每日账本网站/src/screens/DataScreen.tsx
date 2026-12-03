import { useMemo, useState, type ChangeEvent } from 'react'
import { useAuth } from '../auth'
import { Icon } from '../components/Icon'
import { PageHeader } from '../components/ui'
import { Sheet } from '../components/Sheet'
import { useToast } from '../components/Toast'
import { useLedger } from '../store'
import type { Backup } from '../types'
import {
  categoryById,
  currentMonth,
  dateStr,
  downloadFile,
  monthDayLabel,
  pad2,
  PAYMENT_LABELS,
} from '../utils'

function formatExportTime(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '未知'
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日 ${pad2(
    date.getHours(),
  )}:${pad2(date.getMinutes())}`
}

export function DataScreen({ onBack }: { onBack: () => void }) {
  const { user } = useAuth()
  const { txns, categories, makeBackup, importBackup, clearAllData } = useLedger()
  const toast = useToast()
  const [preview, setPreview] = useState<Backup | null>(null)
  const [busy, setBusy] = useState(false)
  const [clearOpen, setClearOpen] = useState(false)
  const [clearText, setClearText] = useState('')

  const active = useMemo(
    () =>
      txns
        .filter((tx) => !tx.deletedAt)
        .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)),
    [txns],
  )
  const dayCount = new Set(active.map((tx) => tx.date)).size
  const firstDate = active[0]?.date

  function exportJson() {
    const backup: Backup = {
      ...makeBackup(),
      ...(user ? { account: { username: user.username } } : {}),
    }
    downloadFile(
      `daily-ledger-backup-${dateStr(new Date()).replace(/-/g, '')}.json`,
      JSON.stringify(backup, null, 2),
      'application/json',
    )
    toast('备份文件已导出')
  }

  function exportCsv() {
    const escape = (value: string) => `"${value.replace(/"/g, '""')}"`
    const header = ['日期', '类型', '分类', '金额', '支付方式', '备注']
    const rows = active.map((tx) => {
      const category = categoryById(categories, tx.categoryId)
      return [
        tx.date,
        tx.type === 'expense' ? '支出' : '收入',
        category.name,
        (tx.amount / 100).toFixed(2),
        PAYMENT_LABELS[tx.payment],
        tx.note,
      ]
    })
    const csv =
      '﻿' +
      [header, ...rows]
        .map((row) => row.map(escape).join(','))
        .join('\r\n')
    downloadFile(`daily-ledger-${currentMonth()}.csv`, csv, 'text/csv;charset=utf-8')
    toast('CSV 已导出')
  }

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    try {
      const text = await file.text()
      const data = JSON.parse(text) as Backup
      if (
        !data ||
        !Array.isArray(data.transactions) ||
        !Array.isArray(data.categories) ||
        !Array.isArray(data.budgets)
      ) {
        throw new Error('invalid')
      }
      setPreview(data)
    } catch {
      toast('文件格式不正确，请选择每日账本导出的备份文件')
    }
  }

  async function runImport(mode: 'merge' | 'replace') {
    if (!preview || busy) return
    setBusy(true)
    try {
      await importBackup(preview, mode)
      setPreview(null)
      toast(mode === 'replace' ? '已覆盖导入备份' : '已合并导入备份')
    } catch {
      toast('导入失败，请稍后重试')
    } finally {
      setBusy(false)
    }
  }

  async function doClear() {
    if (clearText !== '确认清空' || busy) return
    setBusy(true)
    try {
      await clearAllData()
      setClearOpen(false)
      setClearText('')
      toast('当前账号数据已清空')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="subpage">
      <PageHeader title="数据管理" onBack={onBack} />

      <div className="subpage-body">
        <section className="data-stats">
          <div>
            <span>账单</span>
            <strong>{active.length} 笔</strong>
          </div>
          <div>
            <span>记账日</span>
            <strong>{dayCount} 天</strong>
          </div>
          <div>
            <span>起始</span>
            <strong>{firstDate ? monthDayLabel(firstDate) : '—'}</strong>
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <h2>导出</h2>
            <span>随时带走</span>
          </div>

          <button type="button" className="data-action" onClick={exportJson}>
            <span className="setting-icon">
              <Icon name="download" size={19} />
            </span>
            <span className="data-action-main">
              <span>备份为 JSON</span>
              <small>包含账单、分类、预算和设置</small>
            </span>
            <Icon name="chevronRight" size={16} className="setting-chevron" />
          </button>

          <button type="button" className="data-action" onClick={exportCsv}>
            <span className="setting-icon">
              <Icon name="receipt" size={19} />
            </span>
            <span className="data-action-main">
              <span>导出 CSV 表格</span>
              <small>可用 Excel 打开，便于核对</small>
            </span>
            <Icon name="chevronRight" size={16} className="setting-chevron" />
          </button>
        </section>

        <section className="panel">
          <div className="panel-head">
            <h2>导入</h2>
            <span>恢复备份</span>
          </div>

          <label className="data-action">
            <span className="setting-icon">
              <Icon name="upload" size={19} />
            </span>
            <span className="data-action-main">
              <span>导入备份</span>
              <small>支持每日账本导出的 JSON 文件</small>
            </span>
            <span className="text-btn">选择文件</span>
            <input
              type="file"
              accept=".json,application/json"
              hidden
              onChange={(event) => void handleFile(event)}
            />
          </label>
        </section>

        <section className="panel danger-panel">
          <div className="panel-head">
            <h2>危险操作</h2>
          </div>
          <button
            type="button"
            className="data-action is-danger"
            onClick={() => setClearOpen(true)}
          >
            <span className="setting-icon">
              <Icon name="trash" size={19} />
            </span>
            <span className="data-action-main">
              <span>清空当前账号数据</span>
              <small>删除账单、预算和分类设置，账号保留</small>
            </span>
            <Icon name="chevronRight" size={16} className="setting-chevron" />
          </button>
        </section>

        <p className="hint">
          当前账号的数据只保存在当前浏览器。清理浏览器数据、换设备或使用无痕模式前，请先导出备份。
        </p>
      </div>

      <Sheet
        open={Boolean(preview)}
        onClose={() => setPreview(null)}
        title="导入备份"
        subtitle="选择如何合并这份备份。"
      >
        {preview && (
          <>
            <dl className="kv">
              <div>
                <dt>账单</dt>
                <dd>{preview.transactions.length} 笔</dd>
              </div>
              <div>
                <dt>分类</dt>
                <dd>{preview.categories.length} 个</dd>
              </div>
              <div>
                <dt>导出时间</dt>
                <dd>{formatExportTime(preview.exportedAt)}</dd>
              </div>
              {preview.account?.username && (
                <div>
                  <dt>来源账号</dt>
                  <dd>{preview.account.username}</dd>
                </div>
              )}
            </dl>

            {preview.account?.username && user && (
              <p className="hint">
                {preview.account.username === user.username
                  ? '该备份来自当前账号，导入后仍归属当前账号。'
                  : `该备份来自账号「${preview.account.username}」，将导入到当前账号「${user.username}」。`}
              </p>
            )}

            <div className="sheet-actions vertical">
              <button
                type="button"
                className="btn primary wide"
                disabled={busy}
                onClick={() => void runImport('merge')}
              >
                合并导入
              </button>
              <button
                type="button"
                className="btn danger-ghost wide"
                disabled={busy}
                onClick={() => void runImport('replace')}
              >
                覆盖导入（清空现有数据）
              </button>
            </div>

            <p className="hint">合并导入会保留现有数据，相同 ID 的记录以备份为准。</p>
          </>
        )}
      </Sheet>

      <Sheet
        open={clearOpen}
        onClose={() => setClearOpen(false)}
        title="清空当前账号数据？"
        subtitle="当前账号的账单、预算和分类设置都会被删除，账号本身保留。"
      >
        <button type="button" className="btn ghost wide" onClick={exportJson}>
          <Icon name="download" size={16} />
          先导出一份备份
        </button>

        <label className="field">
          <span>输入「确认清空」以继续</span>
          <input
            value={clearText}
            placeholder="确认清空"
            onChange={(event) => setClearText(event.target.value)}
          />
        </label>

        <div className="sheet-actions">
          <button type="button" className="btn ghost" onClick={() => setClearOpen(false)}>
            取消
          </button>
          <button
            type="button"
            className="btn danger"
            disabled={clearText !== '确认清空' || busy}
            onClick={() => void doClear()}
          >
            清空数据
          </button>
        </div>
      </Sheet>
    </div>
  )
}
