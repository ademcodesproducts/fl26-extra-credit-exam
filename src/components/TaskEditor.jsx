import { useEffect, useRef } from 'react'
import { useTasks } from '../store.jsx'
import { addDays, ago, formatShort, nextDow, toKey } from '../lib/dates.js'
import { PRIORITIES, REPEAT_OPTIONS, mailtoHref, nudgeMessage } from '../lib/tasks.js'
import { useModalKeys } from './useModalKeys.js'
import Icon from './Icon.jsx'

// Edits save as you type; there is no Save button to forget.
export default function TaskEditor({ id, onClose }) {
  const { tasks, api, today, people } = useTasks()
  const task = tasks.find((t) => t.id === id)
  const panelRef = useRef(null)
  const onKeyDown = useModalKeys(panelRef, onClose)

  // Closed elsewhere (deleted, undone, or removed in another tab).
  useEffect(() => { if (!task) onClose() }, [task, onClose])

  useEffect(() => {
    panelRef.current?.querySelector('[data-autofocus]')?.focus()
  }, [id])

  if (!task) return null

  const set = (patch, field) => api.update(task.id, patch, field ? `edit:${task.id}:${field}` : null)
  const owner = task.owner.trim()
  const quickDates = [
    { label: 'Today', key: today },
    { label: 'Tomorrow', key: addDays(today, 1) },
    { label: 'Next week', key: nextDow(today, 1) },
  ]
  const nudge = owner ? nudgeMessage(owner, [task], today) : ''

  return (
    <div className="backdrop" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <aside className="editor" role="dialog" aria-modal="true" aria-label="Edit task" ref={panelRef} onKeyDown={onKeyDown}>
        <header className="editor-head">
          <button
            type="button"
            className={`btn ${task.done ? '' : 'primary'}`}
            onClick={() => {
              api.toggle(task.id)
              if (!task.done) onClose()
            }}
          >
            <Icon name="check" size={16} />
            {task.done ? 'Reopen' : 'Mark done'}
          </button>
          <span className="editor-status muted">Saved automatically</span>
          <button type="button" className="icon-btn" aria-label="Close" title="Close (Esc)" onClick={onClose}>
            <Icon name="x" />
          </button>
        </header>

        <div className="editor-body">
          <label className="field">
            <span className="field-label">Task</span>
            <textarea
              className="title-input"
              data-autofocus
              rows={2}
              value={task.title}
              onChange={(e) => set({ title: e.target.value.replace(/\n/g, ' ') }, 'title')}
              onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault() }}
            />
          </label>

          <div className="field">
            <label className="field-label" htmlFor="ed-due">Due</label>
            <div className="field-row">
              <input
                id="ed-due"
                type="date"
                value={task.due || ''}
                onChange={(e) => set({ due: e.target.value || null }, 'due')}
              />
              {quickDates.map((d) => (
                <button
                  key={d.label}
                  type="button"
                  className={`btn small${task.due === d.key ? ' selected' : ''}`}
                  aria-pressed={task.due === d.key}
                  onClick={() => set({ due: d.key })}
                >
                  {d.label}
                </button>
              ))}
              {task.due && !task.repeat && (
                <button type="button" className="btn small ghost" onClick={() => set({ due: null })}>Clear</button>
              )}
            </div>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="ed-repeat">Repeat</label>
            <select
              id="ed-repeat"
              value={task.repeat?.freq || ''}
              onChange={(e) => set({ repeat: e.target.value ? { freq: e.target.value } : null })}
            >
              {REPEAT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            {task.repeat && (
              <p className="hint">When you complete it, the next one is created automatically. Missed occurrences are skipped, not piled up.</p>
            )}
          </div>

          <div className="field">
            <label className="field-label" htmlFor="ed-owner">Waiting on</label>
            <input
              id="ed-owner"
              type="text"
              list="people-list"
              autoComplete="off"
              placeholder="Nobody — it's mine"
              value={task.owner}
              onChange={(e) => set({ owner: e.target.value }, 'owner')}
              onBlur={(e) => { if (e.target.value !== e.target.value.trim()) set({ owner: e.target.value.trim() }, 'owner') }}
            />
            <datalist id="people-list">
              {people.map((p) => <option key={p.key} value={p.name} />)}
            </datalist>
            {owner ? (
              <div className="nudge">
                <span className="muted">
                  {task.lastNudged ? `Last nudged ${ago(task.lastNudged, today)}` : 'Not nudged yet'}
                </span>
                <button
                  type="button"
                  className="btn small"
                  onClick={async () => { if (await api.copy(nudge, 'Check-in message copied')) api.markNudged([task.id]) }}
                >
                  <Icon name="copy" size={14} />Copy check-in
                </button>
                <a
                  className="btn small"
                  href={mailtoHref(`Checking in: ${task.title}`, nudge)}
                  onClick={() => api.markNudged([task.id])}
                >
                  <Icon name="mail" size={14} />Email
                </a>
              </div>
            ) : (
              <p className="hint">For things someone else owes you. They don't need this app; you can send them a check-in.</p>
            )}
          </div>

          <div className="field">
            <span className="field-label" id="ed-prio">Priority</span>
            <div className="segmented" role="radiogroup" aria-labelledby="ed-prio">
              {PRIORITIES.map((p) => (
                <button
                  key={p.value}
                  type="button"
                  role="radio"
                  aria-checked={task.priority === p.value}
                  className={`prio-seg-${p.value}`}
                  onClick={() => set({ priority: p.value })}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <label className="field">
            <span className="field-label">Notes</span>
            <textarea
              rows={5}
              value={task.notes}
              placeholder="Links, context, next steps…"
              onChange={(e) => set({ notes: e.target.value }, 'notes')}
            />
          </label>
        </div>

        <footer className="editor-foot">
          <span className="muted small">
            Created {formatShort(toKey(new Date(task.createdAt)), today)}
            {task.done && task.completedAt ? ` · Done ${formatShort(toKey(new Date(task.completedAt)), today)}` : ''}
          </span>
          <button type="button" className="btn danger ghost" onClick={() => api.remove([task.id])}>
            <Icon name="trash" size={16} />Delete
          </button>
        </footer>
      </aside>
    </div>
  )
}
