import { useEffect, useRef, useState } from 'react'
import { useTasks } from '../store.jsx'
import { useUI, refocusList, rowIndex } from '../ui.js'
import { ago, formatRelative, formatShort, snoozeTargets } from '../lib/dates.js'
import { REPEAT_SHORT, PRIORITIES } from '../lib/tasks.js'
import Icon from './Icon.jsx'
import Avatar from './Avatar.jsx'

function SnoozeMenu({ task, onClose }) {
  const { api, today } = useTasks()
  const ref = useRef(null)
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  const [custom, setCustom] = useState('')

  useEffect(() => {
    ref.current.querySelector('button')?.focus()
    const onDown = (e) => {
      // The parent also holds the toggle button, which handles its own click.
      if (ref.current && !ref.current.parentElement.contains(e.target)) closeRef.current(false)
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [])

  const pick = (due) => {
    const idx = rowIndex(task.id)
    closeRef.current(false)
    if (due === task.due) return
    api.snooze([task.id], due)
    refocusList(task.id, idx)
  }

  const onKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation()
      closeRef.current(true)
      return
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const items = [...ref.current.querySelectorAll('button:not(:disabled), input')]
      const i = items.indexOf(document.activeElement)
      const next = items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]
      if (next && e.target.type !== 'date') { e.preventDefault(); next.focus() }
    }
  }

  return (
    <div className="menu" role="menu" aria-label="Reschedule" ref={ref} data-keys-local onKeyDown={onKeyDown}>
      <div className="menu-title">Reschedule</div>
      {snoozeTargets(today).map((t) => (
        <button type="button" role="menuitem" key={t.label} onClick={() => pick(t.key)}>
          <span>{t.label}</span>
          <span className="muted">{formatShort(t.key, today)}</span>
        </button>
      ))}
      <form
        className="menu-date"
        onSubmit={(e) => { e.preventDefault(); if (custom) pick(custom) }}
      >
        <input type="date" aria-label="Pick a date" value={custom} onChange={(e) => setCustom(e.target.value)} />
        <button type="submit" className="btn small" disabled={!custom}>Set</button>
      </form>
      {task.due && (
        <button type="button" role="menuitem" onClick={() => pick(null)}>
          <span>Remove date</span>
        </button>
      )}
    </div>
  )
}

export default function TaskRow({ task, hideOwner = false, hideDue = false }) {
  const { api, today } = useTasks()
  const { openEditor } = useUI()
  const [snoozeOpen, setSnoozeOpen] = useState(false)
  const rowRef = useRef(null)

  // The global "s" shortcut asks the focused row to open its menu.
  useEffect(() => {
    const el = rowRef.current
    const open = () => setSnoozeOpen(true)
    el.addEventListener('open-snooze', open)
    return () => el.removeEventListener('open-snooze', open)
  }, [])

  const owner = task.owner.trim()
  const overdue = !task.done && task.due && task.due < today
  const dueToday = !task.done && task.due === today
  const dueLabel = task.due ? formatRelative(task.due, today) : ''
  const priority = PRIORITIES[task.priority].label

  const summary = [
    task.title,
    task.done && 'completed',
    task.due && `${overdue ? 'overdue, was due' : 'due'} ${dueLabel}`,
    task.repeat && `repeats ${REPEAT_SHORT[task.repeat.freq].toLowerCase()}`,
    owner && `waiting on ${owner}`,
    task.priority > 0 && `${priority} priority`,
  ].filter(Boolean).join(', ')

  return (
    <li
      ref={rowRef}
      className={`task${task.done ? ' is-done' : ''}${snoozeOpen ? ' has-menu' : ''}`}
      data-task-id={task.id}
      tabIndex={0}
      aria-label={summary}
      onClick={(e) => {
        if (e.target.closest('button, a, input, form, .menu')) return
        openEditor(task.id)
      }}
    >
      <button
        type="button"
        className={`check prio-${task.priority}`}
        role="checkbox"
        aria-checked={task.done}
        aria-label={`${task.done ? 'Reopen' : 'Complete'} “${task.title}”`}
        onClick={() => api.toggle(task.id)}
      >
        <Icon name="check" size={13} />
      </button>

      <div className="task-body">
        <div className="task-title">{task.title}</div>
        <div className="task-meta">
          {task.due && !(hideDue && !overdue) && (
            <span className={`meta${overdue ? ' overdue' : ''}${dueToday ? ' today' : ''}`} title={formatShort(task.due, today)}>
              <Icon name="calendar" size={13} />{dueLabel}
            </span>
          )}
          {task.repeat && (
            <span className="meta"><Icon name="repeat" size={13} />{REPEAT_SHORT[task.repeat.freq]}</span>
          )}
          {owner && !hideOwner && (
            <span className="meta person"><Avatar name={owner} size="xs" />{owner}</span>
          )}
          {owner && task.lastNudged && !task.done && (
            <span className="meta faint">nudged {ago(task.lastNudged, today)}</span>
          )}
          {task.notes.trim() && (
            <span className="meta faint" title="Has notes"><Icon name="note" size={13} />Notes</span>
          )}
        </div>
      </div>

      {task.priority > 0 && !task.done && (
        <span className={`prio-flag prio-${task.priority}`} title={`${priority} priority`}>
          <Icon name="flag" size={14} />
        </span>
      )}

      {!task.done && (
        <div className="task-actions">
          <button
            type="button"
            className="icon-btn"
            aria-label={`Reschedule “${task.title}”`}
            aria-haspopup="menu"
            aria-expanded={snoozeOpen}
            title="Reschedule (s)"
            onClick={() => setSnoozeOpen((o) => !o)}
          >
            <Icon name="clock" />
          </button>
          {snoozeOpen && (
            <SnoozeMenu
              task={task}
              onClose={(refocus) => {
                setSnoozeOpen(false)
                if (refocus) rowRef.current?.focus()
              }}
            />
          )}
        </div>
      )}
    </li>
  )
}
