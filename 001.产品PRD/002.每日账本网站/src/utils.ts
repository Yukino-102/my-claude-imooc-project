import type { Category, Payment, Tx, TxType } from './types'

export const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

export const PAYMENT_LABELS: Record<Payment, string> = {
  wechat: '微信',
  alipay: '支付宝',
  bank: '银行卡',
  cash: '现金',
  none: '未指定',
}

export const PAYMENT_OPTIONS: Payment[] = ['wechat', 'alipay', 'bank', 'cash', 'none']

export function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

export function dateStr(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

export function todayStr(): string {
  return dateStr(new Date())
}

export function parseDate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, (m ?? 1) - 1, d ?? 1)
}

export function addDays(s: string, n: number): string {
  const d = parseDate(s)
  d.setDate(d.getDate() + n)
  return dateStr(d)
}

export function monthOf(s: string): string {
  return s.slice(0, 7)
}

export function currentMonth(): string {
  return todayStr().slice(0, 7)
}

export function addMonths(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number)
  const d = new Date(y, m - 1 + n, 1)
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`
}

export function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number)
  return `${y}年${m}月`
}

export function monthDayLabel(date: string): string {
  const d = parseDate(date)
  return `${d.getMonth() + 1}月${d.getDate()}日`
}

export function weekdayCN(date: string): string {
  return WEEKDAYS[parseDate(date).getDay()]
}

export function daysInMonth(month: string): number {
  const [y, m] = month.split('-').map(Number)
  return new Date(y, m, 0).getDate()
}

export function dayNumber(date: string): number {
  return parseDate(date).getDate()
}

export function daysBetweenInclusive(start: string, end: string): number {
  const a = parseDate(start).getTime()
  const b = parseDate(end).getTime()
  return Math.max(1, Math.round((b - a) / 86400000) + 1)
}

export function fmtAmount(cents: number): string {
  return new Intl.NumberFormat('zh-CN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cents / 100)
}

export function fmtMoney(cents: number): string {
  return `¥${fmtAmount(cents)}`
}

export function fmtSigned(cents: number, type: TxType): string {
  return `${type === 'income' ? '+' : '-'}¥${fmtAmount(cents)}`
}

export function fmtCompact(cents: number): string {
  const yuan = cents / 100
  if (yuan >= 10000) return `${(yuan / 10000).toFixed(1)}万`
  if (yuan >= 1000) return `${(yuan / 1000).toFixed(1)}k`
  return String(Math.round(yuan))
}

export function parseYuan(input: string): number | null {
  const value = Number(input.replace(/,/g, '').trim())
  if (!Number.isFinite(value) || value <= 0) return null
  return Math.round(value * 100)
}

export function yuanInput(cents: number): string {
  return (cents / 100).toFixed(2)
}

export function sum(txs: Tx[]): number {
  return txs.reduce((acc, tx) => acc + tx.amount, 0)
}

export function sumByType(txs: Tx[], type: TxType): number {
  return sum(txs.filter((tx) => tx.type === type))
}

export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ')
}

export function uid(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID()
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

export function unlockedKey(userId: string): string {
  return `dl-unlocked:${userId}`
}

export function remindedKey(userId: string): string {
  return `dl-reminded:${userId}`
}

export async function hashPin(pin: string): Promise<string> {
  const source = `dailyledger:${pin}`
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    try {
      const data = new TextEncoder().encode(source)
      const buffer = await crypto.subtle.digest('SHA-256', data)
      return Array.from(new Uint8Array(buffer))
        .map((byte) => byte.toString(16).padStart(2, '0'))
        .join('')
    } catch {
      // file:// 等环境下可能没有 WebCrypto，退回本地散列
    }
  }
  let first = 0x811c9dc5
  let second = 0x1000193
  for (let index = 0; index < source.length; index += 1) {
    const code = source.charCodeAt(index)
    first = Math.imul(first ^ code, 0x01000193)
    second = Math.imul(second ^ code, 0x85ebca6b)
  }
  return `fallback-${(first >>> 0).toString(16)}${(second >>> 0).toString(16)}`
}

export function downloadFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function groupByDate(txs: Tx[]): Array<{ date: string; txs: Tx[] }> {
  const map = new Map<string, Tx[]>()
  for (const tx of txs) {
    const list = map.get(tx.date)
    if (list) list.push(tx)
    else map.set(tx.date, [tx])
  }
  return Array.from(map.entries())
    .sort((a, b) => (a[0] < b[0] ? 1 : -1))
    .map(([date, list]) => ({
      date,
      txs: list.sort((a, b) => b.createdAt - a.createdAt),
    }))
}

export function sortTxs(txs: Tx[]): Tx[] {
  return [...txs].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1
    return b.createdAt - a.createdAt
  })
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function categoryById(categories: Category[], id: string): Category {
  return (
    categories.find((category) => category.id === id) ?? {
      id,
      name: '未分类',
      type: 'expense',
      icon: 'dots',
      color: '#7A7F76',
      isDefault: true,
      hidden: false,
      sort: 99,
    }
  )
}
