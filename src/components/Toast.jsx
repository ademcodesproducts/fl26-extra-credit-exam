import { useEffect, useState } from 'react'
import { useTasks } from '../store.jsx'
import Icon from './Icon.jsx'

export default function Toast() {
  const { toast, dismissToast, api } = useTasks()
  const [paused, setPaused] = useState(false)
  useEffect(() => setPaused(false), [toast?.id])

  useEffect(() => {
    if (!toast || paused) return
    const timer = setTimeout(dismissToast, toast.undo ? 7000 : 3500)
    return () => clearTimeout(timer)
    // dismissToast is recreated on every render; the toast id is what matters here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toast?.id, paused])

  return (
    <div className="toast-region" aria-live="polite" role="status">
      {toast && (
        <div
          className={`toast ${toast.tone}`}
          key={toast.id}
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onFocus={() => setPaused(true)}
          onBlur={() => setPaused(false)}
        >
          <span>{toast.message}</span>
          {toast.undo && (
            <button type="button" className="toast-btn" onClick={() => { dismissToast(); api.undo() }}>
              <Icon name="undo" size={14} />Undo
            </button>
          )}
          <button type="button" className="icon-btn small" aria-label="Dismiss" onClick={dismissToast}>
            <Icon name="x" size={14} />
          </button>
        </div>
      )}
    </div>
  )
}
