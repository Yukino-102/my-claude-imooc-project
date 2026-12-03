import { Icon } from './Icon'
import { Sheet } from './Sheet'
import { Switch } from './ui'
import { useToast } from './Toast'
import { useLedger } from '../store'

export function ReminderSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { settings, updateSettings } = useLedger()
  const toast = useToast()

  async function toggleReminder(next: boolean) {
    if (next && 'Notification' in window && Notification.permission === 'default') {
      try {
        await Notification.requestPermission()
      } catch {
        // 浏览器不支持权限请求时保持应用内提醒
      }
    }
    if (next && 'Notification' in window && Notification.permission === 'denied') {
      toast('通知权限被拒绝，将改为应用内提醒')
    }
    await updateSettings({ reminderEnabled: next })
    toast(next ? '已开启每日提醒' : '已关闭每日提醒')
  }

  function sendTestNotification() {
    try {
      if ('Notification' in window && Notification.permission === 'granted') {
        new Notification('每日账本', {
          body: '今天记账了吗？花 5 秒记一笔吧。',
          icon: './icon.svg',
        })
        toast('测试提醒已发送')
      } else {
        toast('浏览器未授予通知权限，暂时只能应用内提醒')
      }
    } catch {
      toast('当前环境不支持系统通知')
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="每日提醒"
      subtitle="提醒你每天记一笔，别让账本断档。"
    >
      <div className="form-row">
        <span>开启提醒</span>
        <Switch
          checked={settings.reminderEnabled}
          onChange={(checked) => {
            void toggleReminder(checked)
          }}
          label="开启每日提醒"
        />
      </div>
      <div className="form-row">
        <span>提醒时间</span>
        <input
          type="time"
          className="time-input"
          value={settings.reminderTime}
          aria-label="提醒时间"
          onChange={(event) => {
            void updateSettings({ reminderTime: event.target.value })
          }}
        />
      </div>
      <p className="hint">
        Web 版需要保持页面打开才能提醒；安装到桌面后，提醒会更稳定。当天已经记过账时不会打扰你。
      </p>
      <button type="button" className="btn ghost wide" onClick={sendTestNotification}>
        <Icon name="bell" size={16} />
        发送一条测试提醒
      </button>
    </Sheet>
  )
}
