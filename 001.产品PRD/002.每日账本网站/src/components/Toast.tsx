import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'

interface ToastAction {
  label: string
  onClick: () => void
}

interface ToastData {
  id: number
  message: string
  action?: ToastAction
}

type ShowToast = (message: string, action?: ToastAction) => void

const ToastContext = createContext<ShowToast | null>(null)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastData | null>(null)
  const timer = useRef<number | null>(null)

  const show = useCallback<ShowToast>((message, action) => {
    if (timer.current) window.clearTimeout(timer.current)
    setToast({ id: Date.now(), message, action })
    timer.current = window.setTimeout(() => setToast(null), action ? 5000 : 3000)
  }, [])

  useEffect(() => {
    return () => {
      if (timer.current) window.clearTimeout(timer.current)
    }
  }, [])

  const action = toast?.action

  return (
    <ToastContext.Provider value={show}>
      {children}
      {toast &&
        createPortal(
          <div className="toast" role="status" key={toast.id}>
            <span className="toast-message">{toast.message}</span>
            {action && (
              <button
                type="button"
                className="toast-action"
                onClick={() => {
                  action.onClick()
                  setToast(null)
                }}
              >
                {action.label}
              </button>
            )}
          </div>,
          document.body,
        )}
    </ToastContext.Provider>
  )
}

export function useToast(): ShowToast {
  const context = useContext(ToastContext)
  if (!context) throw new Error('useToast 必须在 ToastProvider 内使用')
  return context
}
