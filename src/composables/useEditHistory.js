import { ref, computed } from 'vue'

const MAX_STEPS = 100
const MAX_CHARS = 8 * 1024 * 1024

// Each operation replaces one span. Keep only the changed text, even on paste,
// paragraph edits and IME commits. Selection hints disambiguate repeated text.
export function textChange(old, next, before, after) {
  let start = 0, end = old.length, newEnd = next.length
  if (before && after && before.start <= after.start &&
      old.length - before.end === next.length - after.start &&
      next.startsWith(old.slice(0, before.start)) && next.endsWith(old.slice(before.end))) {
    start = before.start
    end = before.end
    newEnd = after.start
  } else {
    while (start < end && start < newEnd && old.charCodeAt(start) === next.charCodeAt(start)) start++
    while (start < end && start < newEnd && old.charCodeAt(end - 1) === next.charCodeAt(newEnd - 1)) {
      end--
      newEnd--
    }
  }
  return { start, removed: old.slice(start, end), added: next.slice(start, newEnd), before, after }
}

function weight(step) {
  return step.removed.length + step.added.length
}

export function useEditHistory(getContent, setContent) {
  let current = getContent(), size = 0, lastTyped = null
  const steps = []
  const position = ref(0), count = ref(0)
  function saveState(content = getContent(), { before, after, typing = false, atSave = false } = {}) {
    if (content === current) return
    const step = textChange(current, content, before, after)
    current = content
    for (const undone of steps.splice(position.value)) size -= weight(undone)
    const previous = steps.at(-1)
    const time = performance.now()
    const typed = typing && !step.removed && !step.added.includes('\n')
    if (typed && !atSave && lastTyped != null && time - lastTyped < 700 && previous &&
        previous.start + previous.added.length === step.start) {
      previous.added += step.added
      previous.after = after
    } else steps.push(step)
    lastTyped = typed ? time : null
    size += weight(step)
    while (steps.length > MAX_STEPS || (steps.length > 1 && size > MAX_CHARS))
      size -= weight(steps.shift())
    count.value = position.value = steps.length
  }
  function move(forward) {
    const step = steps[position.value - (forward ? 0 : 1)]
    if (!step) return false
    const insert = forward ? step.added : step.removed
    const remove = forward ? step.removed : step.added
    current = current.slice(0, step.start) + insert + current.slice(step.start + remove.length)
    position.value += forward ? 1 : -1
    lastTyped = null
    setContent(current, forward ? step.after : step.before)
    return true
  }
  function resetHistory(content = getContent()) {
    steps.length = count.value = position.value = size = 0
    current = content
    lastTyped = null
  }
  return {
    saveState, resetHistory, clearHistory: () => resetHistory(),
    undo: () => move(false), redo: () => move(true),
    canUndo: computed(() => position.value > 0),
    canRedo: computed(() => position.value < count.value),
    historyLength: computed(() => count.value + 1)
  }
}
