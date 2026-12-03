import { useMemo, useState, type CSSProperties } from 'react'
import { Icon } from '../components/Icon'
import { Sheet } from '../components/Sheet'
import { useToast } from '../components/Toast'
import { PageHeader, Segmented, Switch } from '../components/ui'
import { CATEGORY_PALETTE, ICON_CHOICES } from '../seed'
import { useLedger } from '../store'
import type { TxType } from '../types'
import { cn } from '../utils'

interface Draft {
  id?: string
  name: string
  type: TxType
  icon: string
  color: string
  hidden: boolean
  isDefault: boolean
}

export function CategoriesScreen({ onBack }: { onBack: () => void }) {
  const { categories, txns, addCategory, updateCategory, deleteCategory } = useLedger()
  const toast = useToast()
  const [tab, setTab] = useState<TxType>('expense')
  const [draft, setDraft] = useState<Draft | null>(null)
  const [error, setError] = useState('')
  const [pendingDelete, setPendingDelete] = useState<Draft | null>(null)

  const counts = useMemo(() => {
    const map = new Map<string, number>()
    for (const tx of txns) {
      if (tx.deletedAt) continue
      map.set(tx.categoryId, (map.get(tx.categoryId) ?? 0) + 1)
    }
    return map
  }, [txns])

  const list = useMemo(
    () =>
      categories
        .filter((category) => category.type === tab)
        .sort((a, b) => a.sort - b.sort),
    [categories, tab],
  )

  function openAdd() {
    setError('')
    setDraft({
      name: '',
      type: tab,
      icon: 'tag',
      color: CATEGORY_PALETTE[tab === 'expense' ? 4 : 5],
      hidden: false,
      isDefault: false,
    })
  }

  function openEdit(id: string) {
    const category = categories.find((item) => item.id === id)
    if (!category) return
    setError('')
    setDraft({ ...category })
  }

  async function save() {
    if (!draft) return
    const name = draft.name.trim()
    if (!name) {
      setError('请填写分类名称')
      return
    }
    if (name.length > 8) {
      setError('分类名称最多 8 个字')
      return
    }
    const duplicate = categories.some(
      (category) =>
        category.type === draft.type &&
        category.name === name &&
        category.id !== draft.id,
    )
    if (duplicate) {
      setError('这个分类名称已经存在')
      return
    }

    try {
      if (draft.id) {
        await updateCategory(draft.id, {
          name,
          icon: draft.icon,
          color: draft.color,
          hidden: draft.hidden,
        })
        toast('分类已更新')
      } else {
        await addCategory({
          name,
          type: draft.type,
          icon: draft.icon,
          color: draft.color,
        })
        toast('分类已添加')
      }
      setDraft(null)
    } catch {
      setError('保存失败，请稍后重试')
    }
  }

  async function confirmDelete() {
    if (!pendingDelete?.id) return
    const count = counts.get(pendingDelete.id) ?? 0
    const name = pendingDelete.name
    await deleteCategory(pendingDelete.id)
    setPendingDelete(null)
    toast(
      count > 0
        ? `已删除「${name}」，${count} 笔账单已归入其他`
        : `已删除「${name}」`,
    )
  }

  return (
    <div className="subpage">
      <PageHeader
        title="分类管理"
        onBack={onBack}
        right={
          <button type="button" className="text-btn" onClick={openAdd}>
            <Icon name="plus" size={16} />
            新增
          </button>
        }
      />

      <div className="subpage-body">
        <Segmented<TxType>
          label="分类类型"
          value={tab}
          onChange={(value) => setTab(value)}
          options={[
            { value: 'expense', label: '支出分类' },
            { value: 'income', label: '收入分类' },
          ]}
        />

        <div className="cat-manage-list">
          {list.map((category) => {
            const count = counts.get(category.id) ?? 0
            const iconStyle = {
              '--cat': category.color,
              background: `${category.color}1c`,
              color: category.color,
            } as CSSProperties
            return (
              <button
                type="button"
                className="cat-manage-row"
                key={category.id}
                onClick={() => openEdit(category.id)}
              >
                <span className="tx-icon" style={iconStyle}>
                  <Icon name={category.icon} size={18} />
                </span>
                <span className="cat-manage-main">
                  <span className="cat-manage-title">
                    {category.name}
                    {category.isDefault && <em>默认</em>}
                    {category.hidden && <em className="is-muted">已隐藏</em>}
                  </span>
                  <span className="cat-manage-sub">{count} 笔账单</span>
                </span>
                <Icon name="chevronRight" size={16} className="setting-chevron" />
              </button>
            )
          })}

          <button type="button" className="add-category" onClick={openAdd}>
            <Icon name="plus" size={18} />
            新增分类
          </button>
        </div>

        <p className="hint">默认分类可以改名、换图标或隐藏，但不能删除。</p>
      </div>

      <Sheet
        open={Boolean(draft)}
        onClose={() => setDraft(null)}
        title={draft?.id ? '编辑分类' : '新增分类'}
      >
        {draft && (
          <div className="category-editor">
            <label className="field">
              <span>名称</span>
              <input
                value={draft.name}
                maxLength={8}
                placeholder="如：咖啡"
                autoFocus
                onChange={(event) => {
                  setDraft({ ...draft, name: event.target.value })
                  setError('')
                }}
              />
            </label>

            <div className="field-block">
              <span className="field-label">图标</span>
              <div className="icon-picker">
                {ICON_CHOICES.map((icon) => (
                  <button
                    key={icon}
                    type="button"
                    className={cn('icon-choice', draft.icon === icon && 'is-active')}
                    style={{ color: draft.color }}
                    aria-label={`选择图标 ${icon}`}
                    aria-pressed={draft.icon === icon}
                    onClick={() => setDraft({ ...draft, icon })}
                  >
                    <Icon name={icon} size={19} />
                  </button>
                ))}
              </div>
            </div>

            <div className="field-block">
              <span className="field-label">颜色</span>
              <div className="color-picker">
                {CATEGORY_PALETTE.map((color) => (
                  <button
                    key={color}
                    type="button"
                    className={cn('color-choice', draft.color === color && 'is-active')}
                    style={{ background: color }}
                    aria-label={`选择颜色 ${color}`}
                    aria-pressed={draft.color === color}
                    onClick={() => setDraft({ ...draft, color })}
                  />
                ))}
              </div>
            </div>

            <div className="form-row">
              <span>在记账页隐藏</span>
              <Switch
                checked={draft.hidden}
                onChange={(checked) => setDraft({ ...draft, hidden: checked })}
                label="在记账页隐藏"
              />
            </div>

            {error && <p className="form-error">{error}</p>}

            <button type="button" className="btn primary wide" onClick={() => void save()}>
              保存
            </button>

            {draft.id && !draft.isDefault && (
              <button
                type="button"
                className="btn danger-ghost wide"
                onClick={() => {
                  setPendingDelete(draft)
                  setDraft(null)
                }}
              >
                <Icon name="trash" size={17} />
                删除分类
              </button>
            )}
          </div>
        )}
      </Sheet>

      <Sheet
        open={Boolean(pendingDelete)}
        onClose={() => setPendingDelete(null)}
        title="删除这个分类？"
        subtitle={
          pendingDelete && (counts.get(pendingDelete.id ?? '') ?? 0) > 0
            ? `该分类下的 ${counts.get(pendingDelete.id ?? '')} 笔账单会移到「其他」。`
            : '删除后无法恢复。'
        }
      >
        <div className="sheet-actions">
          <button
            type="button"
            className="btn ghost"
            onClick={() => setPendingDelete(null)}
          >
            取消
          </button>
          <button type="button" className="btn danger" onClick={() => void confirmDelete()}>
            删除
          </button>
        </div>
      </Sheet>
    </div>
  )
}
