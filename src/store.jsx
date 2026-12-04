import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { createTask, initState, makeId, nextDue, normalizeList, peopleOf, reducer } from './lib/tasks.js'
import {
  STORAGE_KEY, copyText, downloadFile, loadMeta, loadTasks, noteExternalWrite, parseSaved, saveMeta, saveTasks,
} from './lib/storage.js'
import { formatRelative, todayKey } from './lib/dates.js'

const TasksContext = createContext(null)

export function useTasks() {
  return useContext(TasksContext)
}

// The calendar day, kept current across midnight and when a laptop wakes up.
function useToday() {
  const [today, setToday] = useState(todayKey)
  useEffect(() => {
    const check = () => setToday(todayKey())
    const timer = setInterval(check, 30000)
    document.addEventListener('visibilitychange', check)
    window.addEventListener('focus', check)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('focus', check)
    }
  }, [])
  return today
}

const quote = (s) => `“${s.length > 40 ? `${s.slice(0, 39)}…` : s}”`

export function TasksProvider({ children }) {
  const [boot] = useState(loadTasks)
  const [state, dispatch] = useReducer(reducer, boot.tasks, initState)
  const today = useToday()
  const [saveOk, setSaveOk] = useState(!boot.unavailable)
  const [corrupt, setCorrupt] = useState(boot.corrupt)
  const [meta, setMeta] = useState(loadMeta)
  const [toast, setToast] = useState(null)

  const stateRef = useRef(state)
  stateRef.current = state
  const todayRef = useRef(today)
  todayRef.current = today

  // Save on every change. Nothing is written until something actually changes, so unreadable
  // data is never overwritten before the user has had a chance to download it.
  const touched = useRef(false)
  useEffect(() => {
    if (state.tasks === boot.tasks && !touched.current) return
    touched.current = true
    setSaveOk(saveTasks(state.tasks))
  }, [state.tasks, boot.tasks])

  // Ask the browser not to evict our storage under pressure.
  useEffect(() => {
    navigator.storage?.persist?.().catch(() => {})
  }, [])

  // Keep every open tab in sync.
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key !== STORAGE_KEY && e.key !== null) return
      let raw = e.newValue
      if (e.key === null) {
        try { raw = localStorage.getItem(STORAGE_KEY) } catch { return }
      }
      const tasks = raw == null ? [] : parseSaved(raw)
      if (!tasks) return
      noteExternalWrite(raw)
      dispatch({ type: 'external', tasks })
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const notify = useCallback((message, opts = {}) => {
    setToast({ id: makeId(), message, undo: !!opts.undo, tone: opts.tone || 'normal' })
  }, [])

  const api = useMemo(() => {
    const find = (id) => stateRef.current.tasks.find((t) => t.id === id)
    const now = () => Date.now()
    return {
      add(fields) {
        const task = createTask({ ...fields, today: todayRef.current }, now())
        if (!task) return null
        dispatch({ type: 'add', task })
        // Say where it went, since it may land outside the current view.
        const where = task.due ? formatRelative(task.due, todayRef.current) : 'Anytime'
        notify(`Added ${quote(task.title)} · ${where}${task.owner.trim() ? ` · waiting on ${task.owner.trim()}` : ''}`, { undo: true })
        return task
      },
      update(id, patch, coalesce) {
        dispatch({ type: 'update', id, patch, coalesce, today: todayRef.current, now: now() })
      },
      toggle(id) {
        const task = find(id)
        if (!task) return
        dispatch({ type: 'toggle', id, newId: makeId(), today: todayRef.current, now: now() })
        if (task.done) {
          notify(`Reopened ${quote(task.title)}`, { undo: true })
        } else {
          const next = task.repeat ? ` · next: ${formatRelative(nextDue(task, todayRef.current), todayRef.current)}` : ''
          notify(`Completed ${quote(task.title)}${next}`, { undo: true })
        }
      },
      remove(ids) {
        const list = ids.map(find).filter(Boolean)
        if (!list.length) return
        dispatch({ type: 'remove', ids })
        notify(list.length === 1 ? `Deleted ${quote(list[0].title)}` : `Deleted ${list.length} tasks`, { undo: true })
      },
      snooze(ids, due) {
        dispatch({ type: 'setMany', ids, patch: { due }, now: now() })
        const label = due ? formatRelative(due, todayRef.current) : 'no date'
        notify(`${ids.length === 1 ? 'Moved' : `Moved ${ids.length} tasks`} to ${label}`, { undo: true })
      },
      markNudged(ids) {
        dispatch({ type: 'setMany', ids, patch: { lastNudged: todayRef.current }, now: now() })
      },
      undo() {
        if (!stateRef.current.past.length) return notify('Nothing to undo')
        dispatch({ type: 'undo' })
        notify('Undone')
      },
      redo() {
        if (!stateRef.current.future.length) return notify('Nothing to redo')
        dispatch({ type: 'redo' })
        notify('Redone')
      },
      exportBackup() {
        const data = { app: 'task-manager', version: 1, exportedAt: new Date().toISOString(), tasks: stateRef.current.tasks }
        downloadFile(`tasks-backup-${todayRef.current}.json`, JSON.stringify(data, null, 2))
        const next = { ...loadMeta(), lastExport: todayRef.current }
        saveMeta(next)
        setMeta(next)
        notify(`Backup downloaded (${stateRef.current.tasks.length} tasks)`)
      },
      async importBackup(file) {
        let text
        try { text = await file.text() } catch { return notify("Couldn't read that file", { tone: 'error' }) }
        let list = null
        try {
          const data = JSON.parse(text)
          list = normalizeList(Array.isArray(data) ? data : data && data.tasks)
        } catch { list = null }
        if (!list) return notify("That file isn't a task backup", { tone: 'error' })
        if (!list.length) return notify('That backup has no tasks in it')
        const existing = new Set(stateRef.current.tasks.map((t) => t.id))
        const fresh = list.filter((t) => !existing.has(t.id)).length
        dispatch({ type: 'import', tasks: list })
        notify(`Imported backup: ${fresh} new, ${list.length - fresh} already here (newest version kept)`, { undo: true })
      },
      async copy(text, message = 'Copied to clipboard') {
        const ok = await copyText(text)
        notify(ok ? message : "Couldn't access the clipboard", { tone: ok ? 'normal' : 'error' })
        return ok
      },
      downloadCorrupt() {
        if (corrupt) downloadFile(`unreadable-tasks-${todayRef.current}.txt`, corrupt, 'text/plain')
      },
      dismissCorrupt() {
        setCorrupt(null)
      },
    }
  }, [notify, corrupt])

  const people = useMemo(() => peopleOf(state.tasks), [state.tasks])

  const value = useMemo(() => ({
    tasks: state.tasks,
    canUndo: state.past.length > 0,
    today,
    people,
    api,
    toast,
    dismissToast: () => setToast(null),
    saveOk,
    corrupt,
    meta,
  }), [state.tasks, state.past.length, today, people, api, toast, saveOk, corrupt, meta])

  return <TasksContext.Provider value={value}>{children}</TasksContext.Provider>
}
