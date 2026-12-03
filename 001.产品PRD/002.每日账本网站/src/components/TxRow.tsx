import type { CSSProperties } from 'react'
import type { Category, Tx } from '../types'
import { cn, fmtSigned, PAYMENT_LABELS } from '../utils'
import { Icon } from './Icon'

export function TxRow({
  tx,
  category,
  onClick,
}: {
  tx: Tx
  category: Category
  onClick?: () => void
}) {
  const iconStyle = {
    '--cat': category.color,
    background: `${category.color}1c`,
    color: category.color,
  } as CSSProperties

  return (
    <button type="button" className="tx-row" onClick={onClick}>
      <span className="tx-icon" style={iconStyle}>
        <Icon name={category.icon} size={17} />
      </span>
      <span className="tx-main">
        <span className="tx-title">{category.name}</span>
        <span className="tx-sub">{tx.note || PAYMENT_LABELS[tx.payment]}</span>
      </span>
      <span className="tx-leader" aria-hidden="true" />
      <span className={cn('tx-amount', tx.type === 'income' && 'is-income')}>
        {fmtSigned(tx.amount, tx.type)}
      </span>
    </button>
  )
}
