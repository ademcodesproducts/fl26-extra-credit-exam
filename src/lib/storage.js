import { normalizeList } from './tasks.js'

export const STORAGE_KEY = 'taskmanager:v1'
const META_KEY = 'taskmanager:meta'
export const DRAFT_KEY = 'taskmanager:draft'

let lastWritten = null

function serialize(tasks) {
  return JSON.stringify({ version: 1, tasks })
}

// Returns { tasks, corrupt } where corrupt holds unreadable raw data that was set aside, not thrown away.
export function loadTasks() {
  let raw = null
  try {
    raw = localStorage.getItem(STORAGE_KEY)
  } catch {
    return { tasks: [], corrupt: null, unavailable: true }
  }
  if (raw == null) return { tasks: [], corrupt: null }
  const tasks = parseSaved(raw)
  if (tasks) {
    lastWritten = raw
    return { tasks, corrupt: null }
  }
  const backupKey = `${STORAGE_KEY}:unreadable:${Date.now()}`
  try { localStorage.setItem(backupKey, raw) } catch { /* keep going; raw is still returned */ }
  return { tasks: [], corrupt: raw }
}

export function parseSaved(raw) {
  try {
    const data = JSON.parse(raw)
    return normalizeList(Array.isArray(data) ? data : data && data.tasks)
  } catch {
    return null
  }
}

// Returns true when the data is safely on disk.
export function saveTasks(tasks) {
  const json = serialize(tasks)
  if (json === lastWritten) return true
  try {
    localStorage.setItem(STORAGE_KEY, json)
    lastWritten = json
    return true
  } catch {
    return false
  }
}

// Called when another tab wrote; remembers it so we don't echo the same data back.
export function noteExternalWrite(raw) {
  lastWritten = raw
}

export function loadMeta() {
  try {
    return JSON.parse(localStorage.getItem(META_KEY)) || {}
  } catch {
    return {}
  }
}

export function saveMeta(meta) {
  try { localStorage.setItem(META_KEY, JSON.stringify(meta)) } catch { /* non-critical */ }
}

export function readDraft() {
  try { return localStorage.getItem(DRAFT_KEY) || '' } catch { return '' }
}

export function writeDraft(text) {
  try {
    if (text) localStorage.setItem(DRAFT_KEY, text)
    else localStorage.removeItem(DRAFT_KEY)
  } catch { /* non-critical */ }
}

export function downloadFile(filename, text, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // Fallback for non-secure contexts / older browsers.
    const ta = document.createElement('textarea')
    ta.value = text
    ta.setAttribute('readonly', '')
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    let ok = false
    try { ok = document.execCommand('copy') } catch { ok = false }
    ta.remove()
    return ok
  }
}
