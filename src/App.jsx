import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Navigate, NavLink, Route, Routes, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { TasksProvider, useTasks } from './store.jsx'
import { UIContext, focusSearch, refocusList, rowIndex } from './ui.js'
import Sidebar, { VIEWS, useCounts } from './components/Sidebar.jsx'
import TaskEditor from './components/TaskEditor.jsx'
import HelpDialog from './components/HelpDialog.jsx'
import Toast from './components/Toast.jsx'
import Icon from './components/Icon.jsx'
import { AnytimePage, DonePage, PersonPage, SearchPage, TodayPage, UpcomingPage, WaitingPage } from './pages.jsx'
import { addDays, nextDow } from './lib/dates.js'

function SearchBox() {
  const location = useLocation()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const onSearch = location.pathname === '/search'
  const value = onSearch ? params.get('q') || '' : ''
  const back = useRef('/')
  if (!onSearch) back.current = location.pathname

  return (
    <div className="search">
      <Icon name="search" size={16} />
      <input
        type="search"
        placeholder="Search tasks"
        aria-label="Search tasks"
        autoComplete="off"
        value={value}
        onChange={(e) => {
          const q = e.target.value
          if (!q && onSearch) navigate(back.current, { replace: true })
          else navigate(`/search?q=${encodeURIComponent(q)}`, { replace: onSearch })
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            if (value) navigate(back.current, { replace: true })
            e.currentTarget.blur()
          }
          if (e.key === 'ArrowDown' || e.key === 'Enter') {
            const first = document.querySelector('main [data-task-id]')
            if (first) { e.preventDefault(); first.focus() }
          }
        }}
      />
      {!value && <kbd className="search-key" aria-hidden="true">/</kbd>}
    </div>
  )
}

function Banners() {
  const { saveOk, corrupt, api } = useTasks()
  return (
    <>
      {!saveOk && (
        <div className="banner danger" role="alert">
          <Icon name="alert" />
          <span>This browser isn't letting the app save (storage is full or blocked). Your changes will be lost when you close the tab. Download a backup now.</span>
          <button type="button" className="btn small" onClick={api.exportBackup}>Back up</button>
        </div>
      )}
      {corrupt && (
        <div className="banner warn" role="alert">
          <Icon name="alert" />
          <span>Your saved tasks couldn't be read. Nothing was deleted: a copy was set aside. Download it, or restore from a backup.</span>
          <button type="button" className="btn small" onClick={api.downloadCorrupt}>Download</button>
          <button type="button" className="btn small ghost" onClick={api.dismissCorrupt}>Dismiss</button>
        </div>
      )}
    </>
  )
}

function Shell() {
  const { tasks, api, today } = useTasks()
  const counts = useCounts()
  const navigate = useNavigate()
  const location = useLocation()
  const [editingId, setEditingId] = useState(null)
  const [helpOpen, setHelpOpen] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const modalOpen = editingId !== null || helpOpen

  const openEditor = useCallback((id) => setEditingId(id), [])
  const editingRef = useRef(null)
  editingRef.current = editingId
  const closeEditor = useCallback(() => {
    const id = editingRef.current
    setEditingId(null)
    // Return focus to the task that was open, if it's still in the list.
    if (id) setTimeout(() => document.querySelector(`[data-task-id="${CSS.escape(id)}"]`)?.focus(), 0)
  }, [])
  const ui = useMemo(() => ({ openEditor, openHelp: () => setHelpOpen(true) }), [openEditor])

  useEffect(() => { setDrawerOpen(false) }, [location.pathname])

  useEffect(() => {
    const due = counts.today + counts.overdue
    document.title = due ? `(${due}) Today · Tasks` : 'Tasks'
  }, [counts.today, counts.overdue])

  // Global keyboard shortcuts. Ignored while typing or while a dialog handles its own keys.
  const tasksRef = useRef(tasks)
  tasksRef.current = tasks
  useEffect(() => {
    const onKey = (e) => {
      if (e.defaultPrevented || modalOpen || e.isComposing) return
      const target = e.target instanceof Element ? e.target : document.body
      const typing = target.closest('input, textarea, select, [contenteditable="true"]')
      const mod = e.ctrlKey || e.metaKey
      const key = e.key

      if (mod && !e.altKey && !typing) {
        const k = key.toLowerCase()
        if (k === 'z') { e.preventDefault(); return e.shiftKey ? api.redo() : api.undo() }
        if (k === 'y') { e.preventDefault(); return api.redo() }
      }
      if (typing || mod || e.altKey || target.closest('[data-keys-local]')) return

      const row = target.closest('main [data-task-id]')
      const onRow = row && row === target
      const move = (dir) => {
        const rows = [...document.querySelectorAll('main [data-task-id]')]
        if (!rows.length) return
        const i = rows.indexOf(row)
        const next = i < 0 ? (dir > 0 ? rows[0] : rows[rows.length - 1]) : rows[Math.max(0, Math.min(rows.length - 1, i + dir))]
        next.focus()
        next.scrollIntoView({ block: 'nearest' })
      }
      const view = VIEWS.find((v) => v.key === key)

      if (key === 'n') {
        e.preventDefault()
        setDrawerOpen(false)
        const input = document.getElementById('quick-add')
        if (input) return input.focus()
        // Views without a quick-add box (Done, Search) jump to Today first.
        navigate('/')
        return setTimeout(() => document.getElementById('quick-add')?.focus(), 0)
      }
      if (key === '?' || (key === '/' && e.shiftKey)) { e.preventDefault(); return setHelpOpen(true) }
      if (key === '/') { e.preventDefault(); return focusSearch() }
      if (view) { e.preventDefault(); return navigate(view.path) }
      if (key === 'j' || (key === 'ArrowDown' && row)) { e.preventDefault(); return move(1) }
      if (key === 'k' || (key === 'ArrowUp' && row)) { e.preventDefault(); return move(-1) }
      if (key === 'u') { e.preventDefault(); return api.undo() }
      if (key === 'Escape' && row) { return row.blur() }

      if (!row) return
      const id = row.dataset.taskId
      const task = tasksRef.current.find((t) => t.id === id)
      if (!task) return
      const index = rowIndex(id)
      const after = () => refocusList(id, index)

      if (key === 'x' || (key === ' ' && onRow)) { e.preventDefault(); api.toggle(id); return after() }
      if ((key === 'Enter' && onRow) || key === 'e') { e.preventDefault(); return openEditor(id) }
      if (key === 'Delete' || key === 'Backspace' || key === '#') { e.preventDefault(); api.remove([id]); return after() }
      if (task.done) return
      if (key === 't') { e.preventDefault(); if (task.due !== today) api.snooze([id], today); return after() }
      if (key === 'm') { e.preventDefault(); api.snooze([id], addDays(today, 1)); return after() }
      if (key === 'w') { e.preventDefault(); api.snooze([id], nextDow(today, 1)); return after() }
      if (key === 's') { e.preventDefault(); return row.dispatchEvent(new CustomEvent('open-snooze')) }
      if (key === 'p') { e.preventDefault(); api.update(id, { priority: (task.priority + 1) % 4 }); return after() }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [modalOpen, api, navigate, openEditor, today])

  return (
    <UIContext.Provider value={ui}>
      <a className="skip-link" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus() }}>Skip to tasks</a>
      <div className="app">
        <Sidebar open={drawerOpen} onNavigate={() => setDrawerOpen(false)} search={<SearchBox />} />
        {drawerOpen && <div className="drawer-scrim" onClick={() => setDrawerOpen(false)} aria-hidden="true" />}

        <div className="main-col">
          <div className="topbar">
            <button
              type="button"
              className="icon-btn menu-btn"
              aria-label="Open menu"
              aria-expanded={drawerOpen}
              onClick={() => setDrawerOpen((o) => !o)}
            >
              <Icon name="menu" />
            </button>
            <SearchBox />
            <button type="button" className="icon-btn" aria-label="Undo" title="Undo (u)" onClick={api.undo}>
              <Icon name="undo" />
            </button>
          </div>
          <Banners />
          <main id="main" tabIndex={-1}>
            <Routes>
              <Route path="/" element={<TodayPage />} />
              <Route path="/upcoming" element={<UpcomingPage />} />
              <Route path="/anytime" element={<AnytimePage />} />
              <Route path="/waiting" element={<WaitingPage />} />
              <Route path="/people/:key" element={<PersonPage />} />
              <Route path="/done" element={<DonePage />} />
              <Route path="/search" element={<SearchPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </main>
        </div>
      </div>

      <nav className="bottom-nav" aria-label="Views">
        {VIEWS.map((v) => (
          <NavLink key={v.path} to={v.path} end className="bottom-link">
            <span className="bottom-icon">
              <Icon name={v.icon} size={20} />
              {v.path === '/' && counts.today + counts.overdue > 0 && (
                <span className={`dot-count${counts.overdue ? ' danger' : ''}`}>{counts.today + counts.overdue}</span>
              )}
            </span>
            <span>{v.label.replace(' on', '')}</span>
          </NavLink>
        ))}
      </nav>

      {editingId && <TaskEditor id={editingId} onClose={closeEditor} />}
      {helpOpen && <HelpDialog onClose={() => setHelpOpen(false)} />}
      <Toast />
    </UIContext.Provider>
  )
}

export default function App() {
  return (
    <TasksProvider>
      <Shell />
    </TasksProvider>
  )
}
