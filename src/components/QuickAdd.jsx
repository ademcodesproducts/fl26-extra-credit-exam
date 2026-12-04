import { useEffect, useMemo, useState } from 'react'
import { useTasks } from '../store.jsx'
import { parseQuickAdd } from '../lib/parse.js'
import { formatRelative, formatShort } from '../lib/dates.js'
import { PRIORITIES, REPEAT_SHORT } from '../lib/tasks.js'
import { readDraft, writeDraft } from '../lib/storage.js'
import Icon from './Icon.jsx'

// context: defaults from the current view, e.g. { due: today } on Today or { owner: 'Ana' } on Ana's page.
export default function QuickAdd({ context = {}, placeholder }) {
  const { api, today, people } = useTasks()
  const [text, setText] = useState(readDraft)
  const [ignore, setIgnore] = useState(() => new Set())

  // A half-typed task survives reloads and closed tabs.
  useEffect(() => writeDraft(text), [text])
  useEffect(() => { if (!text) setIgnore(new Set()) }, [text])

  const parsed = useMemo(() => (text.trim() ? parseQuickAdd(text, today, ignore) : null), [text, today, ignore])

  // Reuse the existing spelling of a person ("@ana" -> "Ana").
  const owner = parsed?.owner
    ? (people.find((p) => p.key === parsed.owner.toLowerCase())?.name || parsed.owner)
    : ''
  const due = parsed?.due ?? context.due ?? null
  const finalOwner = owner || context.owner || ''

  const submit = (e) => {
    e.preventDefault()
    if (!parsed) return
    const task = api.add({
      title: parsed.title,
      due,
      owner: finalOwner,
      priority: parsed.priority,
      repeat: parsed.repeat ? { freq: parsed.repeat } : null,
    })
    if (!task) return
    setText('')
  }

  const drop = (kind) => setIgnore((s) => new Set(s).add(kind))

  const chips = []
  if (parsed) {
    if (parsed.due) chips.push({ kind: 'due', icon: 'calendar', label: formatShort(parsed.due, today) })
    else if (context.due) chips.push({ kind: null, icon: 'calendar', label: formatRelative(context.due, today) })
    if (parsed.repeat) chips.push({ kind: 'repeat', icon: 'repeat', label: REPEAT_SHORT[parsed.repeat] })
    if (owner) chips.push({ kind: 'owner', icon: 'user', label: `Waiting on ${owner}` })
    else if (context.owner) chips.push({ kind: null, icon: 'user', label: `Waiting on ${context.owner}` })
    if (parsed.priority) chips.push({ kind: 'priority', icon: 'flag', label: PRIORITIES[parsed.priority].label })
  }

  return (
    <form className="quick-add" onSubmit={submit} aria-label="Add a task">
      <div className="quick-add-row">
        <Icon name="plus" className="quick-add-icon" />
        <input
          id="quick-add"
          type="text"
          value={text}
          autoComplete="off"
          enterKeyHint="done"
          placeholder={placeholder || 'Add a task…  e.g. “Send deck to @Ana friday !high”'}
          aria-describedby="quick-add-preview"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Escape') e.currentTarget.blur() }}
        />
        <button type="submit" className="btn primary" disabled={!parsed}>Add</button>
      </div>
      <div id="quick-add-preview" className="quick-add-preview" aria-live="polite">
        {parsed && (
          <>
            <span className="preview-title">“{parsed.title}”</span>
            {chips.map((c) => (
              <span key={c.label} className={`chip${c.kind ? '' : ' subtle'}`}>
                <Icon name={c.icon} size={13} />
                {c.label}
                {c.kind && (
                  <button
                    type="button"
                    className="chip-x"
                    aria-label={`Keep "${c.label}" as text instead`}
                    title="Treat as plain text"
                    onClick={() => drop(c.kind)}
                  >
                    <Icon name="x" size={12} />
                  </button>
                )}
              </span>
            ))}
          </>
        )}
      </div>
    </form>
  )
}
