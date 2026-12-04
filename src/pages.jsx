import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useTasks } from './store.jsx'
import TaskRow from './components/TaskRow.jsx'
import QuickAdd from './components/QuickAdd.jsx'
import Icon from './components/Icon.jsx'
import Avatar from './components/Avatar.jsx'
import { compareOpen, mailtoHref, nudgeMessage, ownerKey, taskLine } from './lib/tasks.js'
import { ago, formatRelative, formatShort, fromKey, toKey } from './lib/dates.js'

function ProgressRing({ done, total }) {
  const r = 17
  const c = 2 * Math.PI * r
  const pct = total ? done / total : 0
  return (
    <div className="progress" role="img" aria-label={`${done} of ${total} done today`}>
      <svg width="44" height="44" viewBox="0 0 44 44" aria-hidden="true">
        <circle className="progress-track" cx="22" cy="22" r={r} />
        <circle
          className="progress-bar"
          cx="22"
          cy="22"
          r={r}
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct)}
          transform="rotate(-90 22 22)"
        />
      </svg>
      <div className="progress-text">
        <strong>{done}/{total}</strong>
        <span>done today</span>
      </div>
    </div>
  )
}

function Page({ title, titleIcon, subtitle, aside, actions, context, placeholder, sections, empty, emptyIcon = 'done', hideOwner }) {
  const { today, api } = useTasks()
  const visible = sections.filter((s) => s.tasks.length)

  const copyList = () => {
    const parts = [title]
    for (const s of visible) {
      parts.push('')
      if (s.title) parts.push(`${s.title}:`)
      for (const t of s.tasks) parts.push(taskLine(t, today))
    }
    api.copy(parts.join('\n'), 'List copied as text, ready to paste anywhere')
  }

  return (
    <>
      <header className="page-head">
        <div className="page-title">
          <h1>{titleIcon}{title}</h1>
          {subtitle && <p className="subtitle">{subtitle}</p>}
        </div>
        <div className="page-side">
          {aside}
          {actions}
          {visible.length > 0 && (
            <button
              type="button"
              className="icon-btn"
              onClick={copyList}
              title="Copy this list as plain text"
              aria-label="Copy this list as plain text"
            >
              <Icon name="copy" size={17} />
            </button>
          )}
        </div>
      </header>

      {context !== false && <QuickAdd context={context} placeholder={placeholder} />}
      {context !== false && <div className="spacer" />}

      {visible.length === 0 ? (
        <div className={emptyIcon ? 'empty' : ''}>
          {emptyIcon && <div className="empty-icon"><Icon name={emptyIcon} size={26} /></div>}
          {empty}
        </div>
      ) : (
        visible.map((s) => (
          <section className="section" key={s.key} aria-label={s.title || title}>
            {s.title && (
              <div className="section-head">
                <h2 className={s.tone || ''}>
                  {s.label || s.title}
                  <span className="count">{s.tasks.length}</span>
                </h2>
                {s.actions}
              </div>
            )}
            <ul className="task-list">
              {s.tasks.map((t) => <TaskRow key={t.id} task={t} hideOwner={hideOwner} hideDue={s.hideDue} />)}
            </ul>
            {s.footer}
          </section>
        ))
      )}
    </>
  )
}

function NudgeButtons({ name, tasks }) {
  const { api, today } = useTasks()
  const message = nudgeMessage(name, tasks, today)
  const ids = tasks.map((t) => t.id)
  return (
    <div className="section-actions">
      <button
        type="button"
        className="btn small"
        onClick={async () => { if (await api.copy(message, `Check-in for ${name} copied`)) api.markNudged(ids) }}
      >
        <Icon name="copy" size={14} />Copy check-in
      </button>
      <a className="btn small" href={mailtoHref(`Checking in (${tasks.length} item${tasks.length > 1 ? 's' : ''})`, message)} onClick={() => api.markNudged(ids)}>
        <Icon name="mail" size={14} />Email
      </a>
    </div>
  )
}

function Welcome() {
  return (
    <div className="welcome">
      <h2>Welcome. Type your first task above.</h2>
      <p>Write it the way you'd say it. Dates, repeats, people and priority are picked up as you type:</p>
      <ul>
        <li><code>Pay rent monthly jan 1</code></li>
        <li><code>Standup notes every weekday</code></li>
        <li><code>Signed contract @Ana friday !!!</code> tracks something Ana owes you</li>
      </ul>
      <p className="muted">
        Everything saves in this browser as you go, and stays in sync across open tabs. Use <strong>Back up</strong> in the
        sidebar to keep a copy you can restore anywhere. Press <kbd>?</kbd> for keyboard shortcuts.
      </p>
    </div>
  )
}

export function TodayPage() {
  const { tasks, today, api } = useTasks()
  const open = tasks.filter((t) => !t.done)
  const overdue = open.filter((t) => t.due && t.due < today).sort(compareOpen)
  const due = open.filter((t) => t.due === today).sort(compareOpen)
  const doneToday = tasks.filter((t) => t.done && t.completedAt && toKey(new Date(t.completedAt)) === today).length
  const upcoming = open.filter((t) => t.due && t.due > today).length
  const longDate = fromKey(today).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })
  const total = doneToday + overdue.length + due.length

  return (
    <Page
      title="Today"
      subtitle={longDate}
      aside={total > 0 ? <ProgressRing done={doneToday} total={total} /> : null}
      emptyIcon={tasks.length === 0 ? null : 'sun'}
      context={{ due: today }}
      placeholder="Add a task for today…  e.g. “Call Ana @Ana !high”"
      sections={[
        {
          key: 'overdue',
          title: 'Overdue',
          tone: 'danger',
          tasks: overdue,
          actions: (
            <div className="section-actions">
              <button type="button" className="btn small" onClick={() => api.snooze(overdue.map((t) => t.id), today)}>
                Move all to today
              </button>
            </div>
          ),
        },
        { key: 'today', title: overdue.length ? 'Today' : null, tasks: due, hideDue: true },
      ]}
      empty={tasks.length === 0 ? <Welcome /> : (
        <>
          <p className="empty-title">{doneToday ? 'All done for today' : 'Nothing due today'}</p>
          <p className="muted">
            {upcoming ? <>You have {upcoming} upcoming. <Link to="/upcoming">See what's next</Link></> : 'Enjoy the quiet.'}
          </p>
        </>
      )}
    />
  )
}

export function UpcomingPage() {
  const { tasks, today } = useTasks()
  const groups = new Map()
  for (const t of tasks.filter((x) => !x.done && x.due && x.due > today).sort(compareOpen)) {
    if (!groups.has(t.due)) groups.set(t.due, [])
    groups.get(t.due).push(t)
  }
  const sections = [...groups].map(([due, list]) => {
    const rel = formatRelative(due, today)
    const short = formatShort(due, today)
    return { key: due, title: rel === short ? short : `${rel} · ${short}`, tasks: list, hideDue: true }
  })
  return (
    <Page
      title="Upcoming"
      subtitle="Everything with a date after today."
      placeholder="Add a task with a date…  e.g. “Renew passport dec 15”"
      sections={sections}
      emptyIcon="calendar"
      empty={<><p className="empty-title">Nothing scheduled ahead</p><p className="muted">Add a date to a task and it shows up here.</p></>}
    />
  )
}

export function AnytimePage() {
  const { tasks } = useTasks()
  const list = tasks
    .filter((t) => !t.done && !t.due)
    .sort((a, b) => b.priority - a.priority || a.createdAt - b.createdAt)
  return (
    <Page
      title="Anytime"
      subtitle="No date yet. Give one a date when it starts to matter."
      sections={[{ key: 'all', tasks: list }]}
      emptyIcon="inbox"
      empty={<><p className="empty-title">No undated tasks</p><p className="muted">Tasks added without a date land here.</p></>}
    />
  )
}

export function WaitingPage() {
  const { tasks, people } = useTasks()
  const sections = people
    .map((p) => {
      const list = tasks.filter((t) => !t.done && ownerKey(t) === p.key).sort(compareOpen)
      return {
        key: p.key,
        title: p.name,
        label: <Link className="person-link" to={`/people/${encodeURIComponent(p.key)}`}><Avatar name={p.name} size="sm" />{p.name}</Link>,
        tasks: list,
        actions: list.length ? <NudgeButtons name={p.name} tasks={list} /> : null,
      }
    })
  return (
    <Page
      title="Waiting on"
      subtitle="Things other people owe you. Send a check-in by email or chat; they never need to open this app."
      placeholder="Add something you're waiting for…  e.g. “Signed contract @Ana friday”"
      sections={sections}
      hideOwner
      emptyIcon="hourglass"
      empty={<><p className="empty-title">You're not waiting on anyone</p><p className="muted">Add <code>@name</code> to a task, or fill in “Waiting on” in its details.</p></>}
    />
  )
}

export function PersonPage() {
  const { key } = useParams()
  const { tasks, people, today } = useTasks()
  const person = people.find((p) => p.key === key)
  const name = person?.name || key
  const mine = tasks.filter((t) => ownerKey(t) === key)
  const open = mine.filter((t) => !t.done).sort(compareOpen)
  const done = mine.filter((t) => t.done).sort((a, b) => b.completedAt - a.completedAt).slice(0, 10)
  const lastNudged = open.map((t) => t.lastNudged).filter(Boolean).sort().pop()

  return (
    <Page
      title={name}
      titleIcon={<Avatar name={name} size="lg" />}
      subtitle={`${open.length} open${lastNudged ? ` · last nudged ${ago(lastNudged, today)}` : ''}`}
      actions={open.length ? <NudgeButtons name={name} tasks={open} /> : null}
      context={{ owner: name }}
      placeholder={`Add something ${name} owes you…`}
      hideOwner
      sections={[
        { key: 'open', title: 'Open', tasks: open },
        { key: 'done', title: 'Recently completed', tasks: done },
      ]}
      emptyIcon="user"
      empty={<><p className="empty-title">Nothing with {name}</p><p className="muted">Add a task above and it will be tracked as waiting on {name}.</p></>}
    />
  )
}

const DONE_LIMIT = 300

export function DonePage() {
  const { tasks, today, api } = useTasks()
  const done = tasks.filter((t) => t.done).sort((a, b) => b.completedAt - a.completedAt)
  const groups = new Map()
  for (const t of done.slice(0, DONE_LIMIT)) {
    const day = toKey(new Date(t.completedAt))
    if (!groups.has(day)) groups.set(day, [])
    groups.get(day).push(t)
  }
  const sections = [...groups].map(([day, list]) => ({ key: day, title: formatRelative(day, today), tasks: list, hideDue: true }))
  if (sections.length && done.length > DONE_LIMIT) {
    sections[sections.length - 1].footer = <p className="muted small more">Showing the latest {DONE_LIMIT} of {done.length}. Use search to find older ones.</p>
  }
  return (
    <Page
      title="Done"
      subtitle={done.length ? `${done.length} completed. Uncheck one to bring it back.` : null}
      context={false}
      actions={done.length ? (
        <button type="button" className="btn small ghost danger" onClick={() => api.remove(done.map((t) => t.id))}>
          <Icon name="trash" size={14} />Clear all
        </button>
      ) : null}
      sections={sections}
      emptyIcon="done"
      empty={<><p className="empty-title">Nothing completed yet</p><p className="muted">Finished tasks are kept here so you can look back or reopen them.</p></>}
    />
  )
}

export function SearchPage() {
  const [params] = useSearchParams()
  const { tasks } = useTasks()
  const q = (params.get('q') || '').trim().toLowerCase()
  const hits = q
    ? tasks.filter((t) => `${t.title}\n${t.notes}\n${t.owner}`.toLowerCase().includes(q))
    : []
  return (
    <Page
      title={q ? `Results for “${params.get('q').trim()}”` : 'Search'}
      context={false}
      sections={[
        { key: 'open', title: 'Open', tasks: hits.filter((t) => !t.done).sort(compareOpen) },
        { key: 'done', title: 'Completed', tasks: hits.filter((t) => t.done).sort((a, b) => b.completedAt - a.completedAt) },
      ]}
      emptyIcon="search"
      empty={<p className="muted">{q ? 'No tasks match. Search looks in titles, notes and people.' : 'Type to search titles, notes and people.'}</p>}
    />
  )
}
