import { useRef, useState } from 'react'
import { NavLink } from 'react-router-dom'
import { useTasks } from '../store.jsx'
import { useUI } from '../ui.js'
import { diffDays } from '../lib/dates.js'
import Icon from './Icon.jsx'
import Avatar from './Avatar.jsx'

export const VIEWS = [
  { path: '/', label: 'Today', icon: 'sun', key: '1' },
  { path: '/upcoming', label: 'Upcoming', icon: 'calendar', key: '2' },
  { path: '/anytime', label: 'Anytime', icon: 'inbox', key: '3' },
  { path: '/waiting', label: 'Waiting on', icon: 'hourglass', key: '4' },
  { path: '/done', label: 'Done', icon: 'done', key: '5' },
]

export function useCounts() {
  const { tasks, today } = useTasks()
  const c = { overdue: 0, today: 0, upcoming: 0, anytime: 0, waiting: 0 }
  for (const t of tasks) {
    if (t.done) continue
    if (t.due && t.due < today) c.overdue++
    else if (t.due === today) c.today++
    else if (t.due) c.upcoming++
    else c.anytime++
    if (t.owner.trim()) c.waiting++
  }
  return c
}

function countFor(path, c) {
  if (path === '/') return c.today + c.overdue
  if (path === '/upcoming') return c.upcoming
  if (path === '/anytime') return c.anytime
  if (path === '/waiting') return c.waiting
  return 0
}

/* ---------- Theme: system / light / dark ---------- */

const THEME_KEY = 'taskmanager:theme'
const THEMES = ['system', 'light', 'dark']
const THEME_ICON = { system: 'monitor', light: 'sun', dark: 'moon' }

export function applyStoredTheme() {
  let theme = 'system'
  try { theme = localStorage.getItem(THEME_KEY) || 'system' } catch { /* default */ }
  if (theme === 'system') delete document.documentElement.dataset.theme
  else document.documentElement.dataset.theme = theme
  return THEMES.includes(theme) ? theme : 'system'
}

function ThemeButton() {
  const [theme, setTheme] = useState(applyStoredTheme)
  const next = THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length]
  return (
    <button
      type="button"
      className="icon-btn"
      title={`Theme: ${theme} (switch to ${next})`}
      aria-label={`Theme: ${theme}. Switch to ${next}`}
      onClick={() => {
        try { localStorage.setItem(THEME_KEY, next) } catch { /* non-critical */ }
        setTheme(applyStoredTheme())
      }}
    >
      <Icon name={THEME_ICON[theme]} size={17} />
    </button>
  )
}

export default function Sidebar({ open, onNavigate, search }) {
  const { people, api, meta, today, tasks, saveOk } = useTasks()
  const { openHelp } = useUI()
  const counts = useCounts()
  const fileRef = useRef(null)

  const lastExport = meta.lastExport
  const backupAge = lastExport ? diffDays(lastExport, today) : null
  const backupStale = tasks.length > 0 && (backupAge === null || backupAge > 7)
  const activePeople = people.filter((p) => p.open > 0)

  return (
    <aside className={`sidebar${open ? ' open' : ''}`} aria-label="Navigation">
      <div className="brand">
        <span className="brand-mark"><Icon name="check" size={15} /></span>
        <span>Tasks</span>
      </div>

      <div className="sidebar-search">{search}</div>

      <nav className="nav">
        {VIEWS.map((v) => {
          const n = countFor(v.path, counts)
          const urgent = v.path === '/' && counts.overdue > 0
          return (
            <NavLink key={v.path} to={v.path} end onClick={onNavigate} className="nav-link">
              <Icon name={v.icon} size={17} />
              <span className="nav-label">{v.label}</span>
              {n > 0 && (
                <span
                  className={`badge${urgent ? ' danger' : ''}`}
                  title={urgent ? `${counts.overdue} overdue` : undefined}
                >
                  {n}
                </span>
              )}
            </NavLink>
          )
        })}
      </nav>

      {activePeople.length > 0 && (
        <nav className="nav people" aria-label="People">
          <div className="nav-heading">People</div>
          {activePeople.map((p) => (
            <NavLink key={p.key} to={`/people/${encodeURIComponent(p.key)}`} onClick={onNavigate} className="nav-link">
              <Avatar name={p.name} size="sm" />
              <span className="nav-label">{p.name}</span>
              <span className="badge">{p.open}</span>
            </NavLink>
          ))}
        </nav>
      )}

      <div className="sidebar-foot">
        <div className="backup-card">
          <div className={`save-state${saveOk ? '' : ' bad'}`} role="status">
            <span className="dot" aria-hidden="true" />
            {saveOk ? 'Saved in this browser' : 'Not saving!'}
          </div>
          <div className={`backup-note${backupStale ? ' warn' : ''}`}>
            Last backup: {lastExport ? (backupAge === 0 ? 'today' : `${backupAge}d ago`) : 'never'}
          </div>
          <div className="foot-actions">
            <button type="button" className="btn small" onClick={api.exportBackup}>
              <Icon name="download" size={14} />Back up
            </button>
            <button type="button" className="btn small ghost" onClick={() => fileRef.current?.click()}>
              <Icon name="upload" size={14} />Restore
            </button>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) api.importBackup(file)
              e.target.value = ''
            }}
          />
        </div>
        <div className="foot-row">
          <button type="button" className="btn small ghost" onClick={openHelp}>
            <Icon name="keyboard" size={15} />Shortcuts
            <kbd>?</kbd>
          </button>
          <ThemeButton />
        </div>
      </div>
    </aside>
  )
}
