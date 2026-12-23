// Folding is view state. Keep it while the document is open, including tab switches.
const byDocument = new WeakMap()
const hiddenBy = new WeakMap()
export const visibleBlock = block => hiddenBy.get(block) || block

export function sectionFolds(doc) {
  if (!byDocument.has(doc)) byDocument.set(doc, new Set())
  const closed = byDocument.get(doc)
  const sections = new Map()
  let root

  // Only headings at the document level own the following blocks. A heading
  // inside a quote or list must never collapse the rest of the document.
  function attach(preview, headings) {
    root = preview
    sections.clear()
    const stack = []
    for (const node of headings) {
      if (node.parentElement !== root || !/^H[1-6]$/.test(node.tagName)) continue
      const level = Number(node.tagName[1])
      while (stack.length && stack.at(-1).level >= level) stack.pop().end = node
      const section = { node, level, id:node.dataset.outlineId, end:null }
      stack.push(section)
      sections.set(node, section)
    }
    const valid = new Set()
    for (const [node, section] of sections) {
      let button = node.querySelector(':scope > .heading-fold')
      if (node.nextElementSibling === section.end) {
        if (button) {
          button.remove()
          node.removeAttribute('aria-label')
        }
        sections.delete(node)
        continue
      }
      if (!button) {
        button = document.createElement('button')
        button.type = 'button'
        button.className = 'heading-fold'
        // Keep the heading's accessible name independent of the toggle action.
        node.setAttribute('aria-label', node.textContent)
        node.append(button)
      }
      section.button = button
      valid.add(section.id)
    }
    for (const id of closed) if (!valid.has(id)) closed.delete(id)
    apply()
  }

  function apply(changed) {
    for (const {node, button, id} of changed ? [changed] : sections.values()) {
      const open = !closed.has(id)
      if (button.getAttribute('aria-expanded') === String(open)) continue
      const action = open ? '折叠' : '展开'
      button.setAttribute('aria-expanded', String(open))
      button.setAttribute('aria-label', action + '章节 ' + node.textContent)
      // A folded title already has a hover summary.
      if (open) button.dataset.tip = '折叠本节'
      else button.removeAttribute('data-tip')
    }
    if (!changed && !closed.size && !root.querySelector(':scope > [data-section-hidden]')) return
    // A visible toggle affects only its own range, including nested folds.
    let parent = changed && closed.has(changed.id) ? changed : null
    const first = changed ? changed.node.nextElementSibling : root.firstElementChild
    for (let node = first; node && node !== changed?.end; node = node.nextElementSibling) {
      if (parent?.end === node) parent = null
      if (parent) hiddenBy.set(node, parent.node)
      else hiddenBy.delete(node)
      node.toggleAttribute('data-section-hidden', !!parent)
      const section = sections.get(node)
      if (!parent && section && closed.has(section.id)) parent = section
    }
  }

  function toggle(button) {
    const section = sections.get(button.parentElement)
    if (section?.button !== button) return
    if (!closed.delete(section.id)) closed.add(section.id)
    apply(section)
  }

  // Reveal only the containing sections. Sibling folds stay intact.
  function reveal(target, includeHeading = false) {
    if (!closed.size || !target) return false
    let block = target
    while (block && block.parentElement !== root) block = block.parentElement
    if (!block || (!hiddenBy.has(block) && !(includeHeading && sections.has(block)))) return false
    const offset = Number(block.dataset.offset)
    let changed = false
    for (const {node, id, end} of sections.values()) {
      if (!closed.has(id)) continue
      if ((node === block && includeHeading) ||
          (Number(node.dataset.offset) < offset && (!end || offset < Number(end.dataset.offset)))) {
        closed.delete(id)
        changed = true
      }
    }
    if (changed) apply()
    return changed
  }

  function expandAll() {
    closed.clear()
    apply()
  }
  return { attach, toggle, reveal, expandAll, get count() { return closed.size } }
}
