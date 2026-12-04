import { useEffect, useRef } from 'react'
import { useModalKeys } from './useModalKeys.js'
import Icon from './Icon.jsx'

const SHORTCUTS = [
  ['Anywhere', [
    ['n', 'New task'],
    ['/', 'Search'],
    ['1 – 5', 'Today · Upcoming · Anytime · Waiting · Done'],
    ['j / k  or  ↓ / ↑', 'Move between tasks'],
    ['u  or  Ctrl/⌘ Z', 'Undo'],
    ['Ctrl/⌘ Shift Z', 'Redo'],
    ['?', 'This help'],
  ]],
  ['On a selected task', [
    ['x  or  Space', 'Complete / reopen'],
    ['Enter  or  e', 'Open details'],
    ['t · m · w', 'Move to today · tomorrow · next week'],
    ['s', 'Reschedule menu'],
    ['p', 'Cycle priority'],
    ['Delete', 'Delete (undoable)'],
    ['Esc', 'Close panel or menu'],
  ]],
]

const SYNTAX = [
  ['friday, tomorrow, next week, in 3 days, dec 15, 12/15', 'Due date'],
  ['every day, every weekday, weekly, every monday, monthly', 'Repeat'],
  ['@Ana', "Waiting on Ana (use @Ana_Lopez for two words)"],
  ['!!!  !!  !', 'High / medium / low priority'],
]

export default function HelpDialog({ onClose }) {
  const ref = useRef(null)
  const onKeyDown = useModalKeys(ref, onClose)
  useEffect(() => { ref.current?.querySelector('button')?.focus() }, [])

  return (
    <div className="backdrop center" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="help-title" ref={ref} onKeyDown={onKeyDown}>
        <header className="dialog-head">
          <h2 id="help-title">Shortcuts &amp; quick add</h2>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}><Icon name="x" /></button>
        </header>
        <div className="help-grid">
          {SHORTCUTS.map(([group, rows]) => (
            <section key={group}>
              <h3>{group}</h3>
              <dl>
                {rows.map(([k, v]) => (
                  <div key={k} className="kv"><dt><kbd>{k}</kbd></dt><dd>{v}</dd></div>
                ))}
              </dl>
            </section>
          ))}
          <section className="span-2">
            <h3>Type it in one line</h3>
            <p className="muted small">The words below are picked up from the title. A preview shows what was understood; tap × on a chip to keep the words as plain text.</p>
            <dl>
              {SYNTAX.map(([k, v]) => (
                <div key={k} className="kv"><dt><code>{k}</code></dt><dd>{v}</dd></div>
              ))}
            </dl>
          </section>
        </div>
      </div>
    </div>
  )
}
