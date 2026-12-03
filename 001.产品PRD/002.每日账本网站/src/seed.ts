import type { Category, Settings } from './types'

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'exp-food', name: '餐饮', type: 'expense', icon: 'bowl', color: '#B4552F', isDefault: true, hidden: false, sort: 1 },
  { id: 'exp-transport', name: '交通', type: 'expense', icon: 'train', color: '#3E6B57', isDefault: true, hidden: false, sort: 2 },
  { id: 'exp-shopping', name: '购物', type: 'expense', icon: 'bag', color: '#8A5A83', isDefault: true, hidden: false, sort: 3 },
  { id: 'exp-home', name: '居住', type: 'expense', icon: 'home', color: '#4C657A', isDefault: true, hidden: false, sort: 4 },
  { id: 'exp-fun', name: '娱乐', type: 'expense', icon: 'game', color: '#A07C3F', isDefault: true, hidden: false, sort: 5 },
  { id: 'exp-medical', name: '医疗', type: 'expense', icon: 'medical', color: '#B1472F', isDefault: true, hidden: false, sort: 6 },
  { id: 'exp-edu', name: '教育', type: 'expense', icon: 'book', color: '#4F6B4A', isDefault: true, hidden: false, sort: 7 },
  { id: 'exp-social', name: '人情', type: 'expense', icon: 'gift', color: '#9A5B4F', isDefault: true, hidden: false, sort: 8 },
  { id: 'exp-comm', name: '通讯', type: 'expense', icon: 'phone', color: '#55727E', isDefault: true, hidden: false, sort: 9 },
  { id: 'exp-other', name: '其他', type: 'expense', icon: 'dots', color: '#7A7F76', isDefault: true, hidden: false, sort: 99 },
  { id: 'inc-salary', name: '工资', type: 'income', icon: 'briefcase', color: '#2F6B4F', isDefault: true, hidden: false, sort: 1 },
  { id: 'inc-bonus', name: '奖金', type: 'income', icon: 'star', color: '#A07C3F', isDefault: true, hidden: false, sort: 2 },
  { id: 'inc-invest', name: '理财', type: 'income', icon: 'trend', color: '#3E6B57', isDefault: true, hidden: false, sort: 3 },
  { id: 'inc-parttime', name: '兼职', type: 'income', icon: 'clock', color: '#4C657A', isDefault: true, hidden: false, sort: 4 },
  { id: 'inc-redpacket', name: '红包', type: 'income', icon: 'envelope', color: '#B1472F', isDefault: true, hidden: false, sort: 5 },
  { id: 'inc-other', name: '其他', type: 'income', icon: 'dots', color: '#7A7F76', isDefault: true, hidden: false, sort: 99 },
]

export const DEFAULT_SETTINGS: Settings = {
  budgetEnabled: false,
  reminderEnabled: false,
  reminderTime: '21:00',
  pinHash: null,
  lastCategoryExpense: 'exp-food',
  lastCategoryIncome: 'inc-salary',
  lastPayment: 'wechat',
}

export const CATEGORY_PALETTE = [
  '#B4552F',
  '#B1472F',
  '#9A5B4F',
  '#A07C3F',
  '#4F6B4A',
  '#3E6B57',
  '#2F6B4F',
  '#55727E',
  '#4C657A',
  '#8A5A83',
  '#7A7F76',
]

export const ICON_CHOICES = [
  'bowl',
  'coffee',
  'train',
  'bag',
  'home',
  'game',
  'medical',
  'book',
  'gift',
  'phone',
  'music',
  'briefcase',
  'star',
  'trend',
  'clock',
  'envelope',
  'wallet',
  'tag',
  'dots',
]
