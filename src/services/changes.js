import { diffChars, diffLines } from 'diff'

// Only refine short replacements. Large hunks keep the bounded line diff.
export function changeSpans({ removed, added, partial }) {
  const simple = { removed:[{ value:removed }], added:[{ value:added }] }
  if (partial || !removed || !added || removed.length+added.length>2400) return simple
  const parts=diffChars(removed,added,{ timeout:5, maxEditLength:160 })
  if (!parts) return simple
  return { removed:parts.filter(p=>!p.added), added:parts.filter(p=>!p.removed) }
}

// Keep pathological rewrites bounded. When the line diff exceeds the budget,
// show the replaced region in full instead of claiming there were no changes.
export function changedLines(oldText, newText) {
  if (oldText === newText) return []
  const parts = oldText.length + newText.length < 4_000_000 &&
    diffLines(oldText, newText, { timeout: 150, maxEditLength: 2000 })
  if (!parts) {
    let start = 0, a = oldText.length, b = newText.length
    while (start < a && start < b && oldText[start] === newText[start]) start++
    while (a > start && b > start && oldText[a - 1] === newText[b - 1]) { a--; b-- }
    let line = 0
    for (let i = 0; i < start; i++) if (newText.charCodeAt(i) === 10) line++
    return [{ line, oldLine: line, removed: oldText.slice(start,a), added: newText.slice(start,b), partial: true }]
  }
  const changes = []
  let oldLine = 0, line = 0, hunk
  for (const part of parts) {
    if (!part.added && !part.removed) hunk = null
    else {
      if (!hunk) {
        hunk = { oldLine, line, removed: '', added: '' }
        changes.push(hunk)
      }
      hunk[part.added ? 'added' : 'removed'] += part.value
    }
    if (!part.added) oldLine += part.count
    if (!part.removed) line += part.count
  }
  return changes
}
