import { computed, shallowReactive } from 'vue'
import { entryLabel } from '../services/disk.js'

// Share the existing position record with the library. A browser file's name
// alone cannot identify it: its handle is verified by webFileIdentity first.
export function positionKey(entry) {
  if (!entry || entry.folder) return
  if (entry.fileKey) return 'read-web:' + entry.fileKey
  if (!entry.handle && entry.path) return 'read-v2:' + entry.path
}

export function readPosition(entry) {
  const key = positionKey(entry)
  if (!key) return
  try {
    const saved = JSON.parse(localStorage.getItem(key))
    if (saved && typeof saved === 'object' && !Array.isArray(saved)) return saved
  } catch {}
}

// Only the small display values are reactive. Scrolling within a percentage
// point should not refresh every file row or read from storage again.
const summaries = shallowReactive(new Map())
function summary(saved) {
  if (!Number.isFinite(saved?.ratio)) return null
  return {
    percent: saved.fits ? 100 : Math.round(Math.min(1, Math.max(0, saved.ratio)) * 100),
    section: saved.section || saved.id || ''
  }
}
export function saveReadingPosition(entry, saved) {
  const key = positionKey(entry)
  if (!key) return
  const last = summaries.get(key)
  const next = summary(saved)
  if (last?.percent !== next?.percent || last?.section !== next?.section) summaries.set(key, next)
  try { localStorage.setItem(key, JSON.stringify(saved)) } catch {}
}

export function useReadingHistory(recent) {
  const files = computed(() => recent.value.map(entry => {
    const key = positionKey(entry)
    return { entry, key, label:entryLabel(entry, recent.value), saved: key && summary(readPosition(entry)) }
  }))
  return computed(() => files.value.map(({entry,key,label,saved}) => ({
    entry, label, progress: summaries.has(key) ? summaries.get(key) : saved
  })))
}
