// Quick-add parser: "Send contract to @Ana friday !high every week" ->
// { title: 'Send contract to', owner: 'Ana', due: <friday>, priority: 3, repeat: 'weekly' }.
// Anything the user turns off (via the preview chips) is left in the title as plain text.

import { addDays, addMonths, nextDow, WEEKDAYS, MONTHS, isValidKey } from './dates.js'

const REPEAT_WORDS = {
  daily: 'daily', everyday: 'daily', weekdays: 'weekdays', weekly: 'weekly',
  biweekly: 'biweekly', fortnightly: 'biweekly', monthly: 'monthly', yearly: 'yearly', annually: 'yearly',
}
const EVERY_UNITS = { day: 'daily', weekday: 'weekdays', week: 'weekly', month: 'monthly', year: 'yearly' }
const PRIORITY_WORDS = {
  '!!!': 3, '!high': 3, '!h': 3, '!!': 2, '!med': 2, '!medium': 2, '!m': 2, '!': 1, '!low': 1, '!l': 1,
}
const NUMBER_WORDS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 }
const DATE_PREFIXES = new Set(['on', 'by', 'due'])

function monthIndex(word) {
  if (word.length < 3) return -1
  return MONTHS.findIndex((m) => m === word || (word.length === 3 && m.startsWith(word)) || (word === 'sept' && m === 'september'))
}

// Builds a date in the coming year: "Jan 5" typed in December means next January.
function upcomingDate(today, month, day, year) {
  const yearNow = Number(today.slice(0, 4))
  const make = (y) => {
    const key = `${y}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    return isValidKey(key) ? key : null
  }
  if (year) return make(year < 100 ? 2000 + year : year)
  const key = make(yearNow)
  if (!key) return make(yearNow + 1)
  return key < today ? make(yearNow + 1) : key
}

function matchDate(w, i, today) {
  const at = (k) => w(i + k)
  const word = at(0)
  if (['today', 'tonight', 'tod'].includes(word)) return { key: today, len: 1 }
  if (['tomorrow', 'tmr', 'tmrw'].includes(word)) return { key: addDays(today, 1), len: 1 }
  const dow = WEEKDAYS.indexOf(word)
  if (dow >= 0) return { key: nextDow(today, dow, true), len: 1 }
  if (word === 'next') {
    const d = WEEKDAYS.indexOf(at(1))
    if (d >= 0) return { key: nextDow(today, d, false), len: 2 }
    if (at(1) === 'week') return { key: nextDow(today, 1), len: 2 }
    if (at(1) === 'month') return { key: addMonths(today, 1), len: 2 }
  }
  if (word === 'weekend') return { key: nextDow(today, 6, true), len: 1 }
  if (word === 'this' && at(1) === 'weekend') return { key: nextDow(today, 6, true), len: 2 }
  if (word === 'in') {
    const n = /^\d{1,3}$/.test(at(1)) ? Number(at(1)) : NUMBER_WORDS[at(1)]
    const unit = at(2).replace(/s$/, '')
    if (n && unit === 'day') return { key: addDays(today, n), len: 3 }
    if (n && unit === 'week') return { key: addDays(today, 7 * n), len: 3 }
    if (n && unit === 'month') return { key: addMonths(today, n), len: 3 }
  }
  if (isValidKey(word)) return { key: word, len: 1 }
  const slash = word.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?$/)
  if (slash) {
    const key = upcomingDate(today, Number(slash[1]) - 1, Number(slash[2]), slash[3] && Number(slash[3]))
    if (key) return { key, len: 1 }
  }
  const m = monthIndex(word)
  const dayMatch = at(1).match(/^(\d{1,2})(st|nd|rd|th)?$/)
  if (m >= 0 && dayMatch) {
    const key = upcomingDate(today, m, Number(dayMatch[1]))
    if (key) return { key, len: 2 }
  }
  return null
}

function matchRepeat(w, i, today, everyOnly) {
  const word = w(i)
  if (REPEAT_WORDS[word] && !everyOnly) return { repeat: REPEAT_WORDS[word], len: 1 }
  if (word !== 'every') return null
  if (w(i + 1) === 'other' && w(i + 2) === 'week') return { repeat: 'biweekly', len: 3 }
  const unit = EVERY_UNITS[w(i + 1)]
  if (unit) return { repeat: unit, len: 2 }
  const dow = WEEKDAYS.indexOf(w(i + 1))
  if (dow >= 0) return { repeat: 'weekly', due: nextDow(today, dow, true), len: 2 }
  return null
}

export function parseQuickAdd(input, today, ignore = new Set()) {
  const tokens = input.trim().split(/\s+/).filter(Boolean)
  const w = (i) => (tokens[i] || '').toLowerCase().replace(/[,;.]+$/, '')
  const kept = []
  const out = { due: null, owner: '', priority: 0, repeat: null }
  // An explicit "every ..." phrase wins, so "Weekly sync every monday" keeps "Weekly" in the title.
  const hasEvery = tokens.some((_, i) => w(i) === 'every' && matchRepeat(w, i, today, true))

  for (let i = 0; i < tokens.length; ) {
    const raw = tokens[i].replace(/[,;.]+$/, '')

    if (!ignore.has('owner') && !out.owner) {
      const m = raw.match(/^@([\p{L}\p{N}][\p{L}\p{N}_.'-]*)$/u)
      if (m) { out.owner = m[1].replace(/_/g, ' '); i++; continue }
    }
    if (!ignore.has('priority') && !out.priority && PRIORITY_WORDS[w(i)]) {
      out.priority = PRIORITY_WORDS[w(i)]; i++; continue
    }
    if (!ignore.has('repeat') && !out.repeat) {
      const r = matchRepeat(w, i, today, hasEvery)
      if (r) {
        out.repeat = r.repeat
        if (r.due && !out.due && !ignore.has('due')) out.due = r.due
        i += r.len; continue
      }
    }
    if (!ignore.has('due') && !out.due) {
      const d = matchDate(w, i, today)
      if (d) {
        if (kept.length && kept[kept.length - 1].i === i - 1 && DATE_PREFIXES.has(kept[kept.length - 1].word)) kept.pop()
        out.due = d.key; i += d.len; continue
      }
    }
    kept.push({ i, text: tokens[i], word: w(i) })
    i++
  }

  const title = kept.map((k) => k.text).join(' ')
  // Typing only "tomorrow" should still make a task called "tomorrow", not nothing.
  if (!title) return { title: input.trim(), due: null, owner: '', priority: 0, repeat: null }
  if (out.repeat && !out.due && !ignore.has('due')) out.due = today
  return { title, ...out }
}

