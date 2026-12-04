import { createContext, useContext } from 'react'

// Layout-level actions (open the editor, help) that rows and pages can trigger.
export const UIContext = createContext({ openEditor: () => {}, openHelp: () => {} })
export const useUI = () => useContext(UIContext)

// After a row disappears (completed, deleted, snoozed away), keep keyboard focus in the list
// at the same position instead of dropping it to the page body.
export function refocusList(id, index) {
  setTimeout(() => {
    const same = document.querySelector(`[data-task-id="${CSS.escape(id)}"]`)
    if (same) return same.focus()
    const rows = document.querySelectorAll('main [data-task-id]')
    if (rows.length) rows[Math.min(index, rows.length - 1)].focus()
  }, 0)
}

// Stable color per person, so "Ana" is always the same color everywhere.
export function hueOf(name) {
  let h = 0
  for (const c of name.toLowerCase()) h = (h * 31 + c.charCodeAt(0)) % 360
  return h
}

export function initials(name) {
  const parts = name.trim().split(/\s+/)
  return ((parts[0]?.[0] || '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase()
}

// Focus whichever search box is visible (sidebar on desktop, top bar on phones).
export function focusSearch() {
  const input = [...document.querySelectorAll('.search input')].find((el) => el.offsetParent !== null)
  input?.focus()
  input?.select()
}

export function rowIndex(id) {
  return [...document.querySelectorAll('main [data-task-id]')].findIndex((r) => r.dataset.taskId === id)
}
