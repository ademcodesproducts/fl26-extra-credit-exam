import { addDays, addMonths, dayOfWeek, fromKey, isValidKey, formatShort, diffDays } from './dates.js'

export const REPEAT_OPTIONS = [
  { value: '', label: "Doesn't repeat" },
  { value: 'daily', label: 'Every day' },
  { value: 'weekdays', label: 'Every weekday' },
  { value: 'weekly', label: 'Every week' },
  { value: 'biweekly', label: 'Every 2 weeks' },
  { value: 'monthly', label: 'Every month' },
  { value: 'yearly', label: 'Every year' },
]
const FREQS = new Set(REPEAT_OPTIONS.map((o) => o.value).filter(Boolean))

export const REPEAT_SHORT = {
  daily: 'Daily', weekdays: 'Weekdays', weekly: 'Weekly', biweekly: 'Every 2 wks', monthly: 'Monthly', yearly: 'Yearly',
}

export const PRIORITIES = [
  { value: 0, label: 'None' },
  { value: 1, label: 'Low' },
  { value: 2, label: 'Medium' },
  { value: 3, label: 'High' },
]

export function makeId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID()
  return `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`
}

// Coerces anything (old saves, imported files, hand-edited JSON) into a valid task, or null.
export function normalizeTask(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.title !== 'string') return null
  // Never drop a task just because its title is blank (e.g. saved mid-edit); give it a placeholder.
  const title = typeof raw.title === 'string' && raw.title.trim() ? raw.title : 'Untitled task'
  const now = Date.now()
  const num = (v, fallback) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback)
  const repeat = raw.repeat && FREQS.has(raw.repeat.freq)
    ? { freq: raw.repeat.freq, anchor: num(raw.repeat.anchor, null) }
    : null
  const done = raw.done === true
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : makeId(),
    title,
    notes: typeof raw.notes === 'string' ? raw.notes : '',
    due: isValidKey(raw.due) ? raw.due : null,
    priority: [0, 1, 2, 3].includes(raw.priority) ? raw.priority : 0,
    owner: typeof raw.owner === 'string' ? raw.owner : '',
    repeat,
    done,
    completedAt: done ? num(raw.completedAt, now) : null,
    createdAt: num(raw.createdAt, now),
    updatedAt: num(raw.updatedAt, now),
    lastNudged: isValidKey(raw.lastNudged) ? raw.lastNudged : null,
    spawnedId: typeof raw.spawnedId === 'string' ? raw.spawnedId : null,
  }
}

export function normalizeList(list) {
  if (!Array.isArray(list)) return null
  const seen = new Set()
  const out = []
  for (const raw of list) {
    const t = normalizeTask(raw)
    if (!t) continue
    if (seen.has(t.id)) t.id = makeId()
    seen.add(t.id)
    out.push(t)
  }
  return out
}

export const ownerKey = (t) => t.owner.trim().toLowerCase()

/* ---------- Recurrence ---------- */

function advance(key, repeat) {
  switch (repeat.freq) {
    case 'daily': return addDays(key, 1)
    case 'weekdays': {
      let next = addDays(key, 1)
      while (dayOfWeek(next) === 0 || dayOfWeek(next) === 6) next = addDays(next, 1)
      return next
    }
    case 'weekly': return addDays(key, 7)
    case 'biweekly': return addDays(key, 14)
    case 'monthly': return addMonths(key, 1, repeat.anchor)
    case 'yearly': return addMonths(key, 12, repeat.anchor)
    default: return addDays(key, 1)
  }
}

// The next occurrence after completing a repeating task. It always moves forward at least
// once, then skips missed occurrences so a slipped daily task doesn't create a pile of overdue copies.
export function nextDue(task, today) {
  let next = advance(task.due || today, task.repeat)
  for (let i = 0; next <= today && i < 5000; i++) next = advance(next, task.repeat)
  return next
}

function withAnchor(task) {
  if (!task.repeat) return task
  const anchor = task.due && (task.repeat.freq === 'monthly' || task.repeat.freq === 'yearly')
    ? fromKey(task.due).getDate()
    : null
  return anchor === task.repeat.anchor ? task : { ...task, repeat: { ...task.repeat, anchor } }
}

export function createTask(fields, now = Date.now()) {
  const base = normalizeTask({ ...fields, id: fields.id || makeId(), createdAt: now, updatedAt: now })
  return base && withAnchor(base.repeat && !base.due ? { ...base, due: fields.today } : base)
}

/* ---------- Reducer with undo/redo ---------- */

const HISTORY_LIMIT = 100

export function initState(tasks) {
  return { tasks, past: [], future: [], coalesce: null }
}

function commit(state, tasks, coalesce = null) {
  if (tasks === state.tasks) return state
  const merge = coalesce && coalesce === state.coalesce
  return {
    tasks,
    past: merge ? state.past : [...state.past, state.tasks].slice(-HISTORY_LIMIT),
    future: [],
    coalesce,
  }
}

export function reducer(state, action) {
  const { tasks } = state
  const now = action.now ?? Date.now()
  switch (action.type) {
    case 'add':
      return commit(state, [...tasks, action.task])

    case 'update': {
      let changed = false
      const next = tasks.map((t) => {
        if (t.id !== action.id) return t
        changed = true
        let u = { ...t, ...action.patch, updatedAt: now }
        if ('repeat' in action.patch || 'due' in action.patch) {
          if (u.repeat && !u.due) u.due = action.today
          u = withAnchor(u)
        }
        return u
      })
      return changed ? commit(state, next, action.coalesce || null) : state
    }

    case 'toggle': {
      const task = tasks.find((t) => t.id === action.id)
      if (!task) return state
      if (!task.done) {
        let spawned = null
        if (task.repeat) {
          spawned = {
            ...task,
            id: action.newId,
            due: nextDue(task, action.today),
            done: false,
            completedAt: null,
            createdAt: now,
            updatedAt: now,
            lastNudged: null,
            spawnedId: null,
          }
        }
        const next = tasks.map((t) => (t.id === task.id
          ? { ...t, done: true, completedAt: now, updatedAt: now, spawnedId: spawned ? spawned.id : null }
          : t))
        return commit(state, spawned ? [...next, spawned] : next)
      }
      // Re-opening: take back the next occurrence it created, unless that one was already touched.
      const spawn = task.spawnedId && tasks.find((t) => t.id === task.spawnedId)
      const dropSpawn = spawn && !spawn.done && spawn.updatedAt === spawn.createdAt
      const next = tasks
        .filter((t) => !(dropSpawn && t.id === spawn.id))
        .map((t) => (t.id === task.id ? { ...t, done: false, completedAt: null, spawnedId: null, updatedAt: now } : t))
      return commit(state, next)
    }

    case 'remove': {
      const ids = new Set(action.ids)
      const next = tasks.filter((t) => !ids.has(t.id))
      return next.length === tasks.length ? state : commit(state, next)
    }

    case 'setMany': {
      // Applies the same patch to several tasks (snooze all, nudge all).
      const ids = new Set(action.ids)
      const next = tasks.map((t) => (ids.has(t.id) ? { ...t, ...action.patch, updatedAt: now } : t))
      return commit(state, next)
    }

    case 'import': {
      // Merge by id; for a task present in both, keep whichever was edited last.
      const byId = new Map(tasks.map((t) => [t.id, t]))
      for (const t of action.tasks) {
        const existing = byId.get(t.id)
        if (!existing || t.updatedAt > existing.updatedAt) byId.set(t.id, t)
      }
      return commit(state, [...byId.values()])
    }

    case 'undo': {
      if (!state.past.length) return state
      return {
        tasks: state.past[state.past.length - 1],
        past: state.past.slice(0, -1),
        future: [tasks, ...state.future].slice(0, HISTORY_LIMIT),
        coalesce: null,
      }
    }

    case 'redo': {
      if (!state.future.length) return state
      return {
        tasks: state.future[0],
        past: [...state.past, tasks],
        future: state.future.slice(1),
        coalesce: null,
      }
    }

    case 'external':
      // Another tab saved. Take its copy, and drop history so undo can't revert the other tab's work.
      return initState(action.tasks)

    default:
      return state
  }
}

/* ---------- Ordering and grouping ---------- */

export function compareOpen(a, b) {
  if (a.due !== b.due) {
    if (!a.due) return 1
    if (!b.due) return -1
    return a.due < b.due ? -1 : 1
  }
  if (a.priority !== b.priority) return b.priority - a.priority
  return a.createdAt - b.createdAt
}

export function peopleOf(tasks) {
  const map = new Map()
  for (const t of tasks) {
    const key = ownerKey(t)
    if (!key) continue
    if (!map.has(key)) map.set(key, { key, name: t.owner.trim(), open: 0 })
    if (!t.done) map.get(key).open++
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name))
}

/* ---------- Plain-text output for people who never open the app ---------- */

export function dueText(task, today) {
  if (!task.due) return ''
  const diff = diffDays(today, task.due)
  const label = formatShort(task.due, today)
  if (diff < 0) return `was due ${label}`
  if (diff === 0) return 'due today'
  if (diff === 1) return 'due tomorrow'
  return `due ${label}`
}

export function taskLine(task, today) {
  const bits = [dueText(task, today), task.owner.trim() && `waiting on ${task.owner.trim()}`].filter(Boolean)
  return `- [${task.done ? 'x' : ' '}] ${task.title}${bits.length ? ` (${bits.join(', ')})` : ''}`
}

export function nudgeMessage(person, tasks, today) {
  const first = person.split(/\s+/)[0]
  if (tasks.length === 1) {
    const t = tasks[0]
    const due = dueText(t, today)
    return `Hi ${first}, just checking in on "${t.title}"${due ? ` (${due})` : ''}. Any update? Thanks!`
  }
  const lines = tasks.map((t) => {
    const due = dueText(t, today)
    return `- ${t.title}${due ? ` (${due})` : ''}`
  })
  return `Hi ${first},\n\nQuick check-in on a few things I'm waiting on from you:\n\n${lines.join('\n')}\n\nAny updates? Thanks!`
}

export function mailtoHref(subject, body) {
  return `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
}
