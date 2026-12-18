// UTF-16 offsets match textarea.selectionStart and the Markdown token offsets.
export function lineStarts(text) {
  const starts = [0]
  for (let i = text.indexOf('\n'); i >= 0; i = text.indexOf('\n', i + 1)) starts.push(i + 1)
  return starts
}

export function lineOf(starts, offset) {
  let lo = 0, hi = starts.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (starts[mid] <= offset) lo = mid + 1
    else hi = mid
  }
  return Math.max(0, lo - 1)
}

export function uniqueSelection(raw, text) {
  const value = text.trim()
  const start = value ? raw.indexOf(value) : -1
  if (start < 0 || start !== raw.lastIndexOf(value)) return null
  return { start, end: start + value.length }
}
