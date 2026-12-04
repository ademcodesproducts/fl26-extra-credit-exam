// All task dates are local calendar days stored as 'YYYY-MM-DD' strings.
// Strings compare correctly with < and >, and they never shift with timezones.

const pad = (n) => String(n).padStart(2, '0')

export function toKey(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function fromKey(key) {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function todayKey(now = new Date()) {
  return toKey(now)
}

export function isValidKey(key) {
  if (typeof key !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return false
  return toKey(fromKey(key)) === key
}

export function addDays(key, n) {
  const d = fromKey(key)
  d.setDate(d.getDate() + n)
  return toKey(d)
}

// Adds months, clamping to the end of shorter months.
// anchorDay keeps "the 31st" meaning the last day of every month instead of drifting to the 28th.
export function addMonths(key, n, anchorDay) {
  const d = fromKey(key)
  const day = anchorDay || d.getDate()
  const y = d.getFullYear()
  const m = d.getMonth() + n
  const lastDay = new Date(y, m + 1, 0).getDate()
  return toKey(new Date(y, m, Math.min(day, lastDay)))
}

export function dayOfWeek(key) {
  return fromKey(key).getDay()
}

export function diffDays(from, to) {
  return Math.round((fromKey(to) - fromKey(from)) / 86400000)
}

// Next date falling on `dow` (0 = Sunday). includeToday lets "friday" on a Friday mean today.
export function nextDow(fromKeyStr, dow, includeToday = false) {
  const delta = (dow - dayOfWeek(fromKeyStr) + 7) % 7
  return addDays(fromKeyStr, delta === 0 && !includeToday ? 7 : delta)
}

export const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
export const MONTHS = [
  'january', 'february', 'march', 'april', 'may', 'june',
  'july', 'august', 'september', 'october', 'november', 'december',
]

const SHORT_DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const SHORT_MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function formatShort(key, today) {
  const d = fromKey(key)
  const base = `${SHORT_DAY[d.getDay()]}, ${SHORT_MONTH[d.getMonth()]} ${d.getDate()}`
  return d.getFullYear() === fromKey(today).getFullYear() ? base : `${base}, ${d.getFullYear()}`
}

// Human label relative to today: "Today", "Tomorrow", "Friday", "3 days ago", "Mon, Dec 14".
export function formatRelative(key, today) {
  const diff = diffDays(today, key)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Tomorrow'
  if (diff === -1) return 'Yesterday'
  if (diff > 1 && diff < 7) return WEEKDAYS[dayOfWeek(key)].replace(/^./, (c) => c.toUpperCase())
  if (diff < -1 && diff > -7) return `${-diff} days ago`
  return formatShort(key, today)
}

export function ago(key, today) {
  const diff = diffDays(key, today)
  if (diff <= 0) return 'today'
  if (diff === 1) return 'yesterday'
  return `${diff}d ago`
}

// Common snooze targets, computed from today.
export function snoozeTargets(today) {
  const dow = dayOfWeek(today)
  // Skip "This weekend" when it would just repeat "Today" or "Tomorrow".
  const weekend = dow === 5 || dow === 6 || dow === 0 ? null : nextDow(today, 6)
  return [
    { label: 'Today', key: today },
    { label: 'Tomorrow', key: addDays(today, 1) },
    weekend && { label: 'This weekend', key: weekend },
    { label: 'Next week', key: nextDow(today, 1) },
    { label: 'In a month', key: addMonths(today, 1) },
  ].filter(Boolean)
}
