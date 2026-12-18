import { nextTick, watch } from 'vue'

// Reuse the renderer’s block index. Only the previous and current blocks change
// when advancing through a document, even with thousands of paragraphs.
export function useReadingFocus(preview, enabled, index, scrollTo) {
  let root, current, observer, directedTop
  const anchor = .4

  function blockOf(node) {
    while (node && node.parentNode !== root) node = node.parentNode
    return node?.hasAttribute?.('data-source-line') ? node : null
  }

  function choose(block) {
    if (current === block) return
    if (current) {
      observer.unobserve(current)
      current.removeAttribute('data-reading-current')
    }
    current = block
    root.toggleAttribute('data-reading-focus', !!current)
    if (current) {
      current.setAttribute('data-reading-current', '')
      observer.observe(current)
    }
  }

  function follow() {
    const nodes = index.blocks
    if (!nodes.length) return choose(null)
    const box = root.getBoundingClientRect()
    // Include the ends of the document, which cannot scroll to the reading line.
    if (root.scrollTop <= 1) {
      const lead = nodes[0].matches('h1,h2,h3,h4,h5,h6') && nodes[1]
      return choose(lead && lead.getBoundingClientRect().top < box.bottom ? lead : nodes[0])
    }
    if (root.scrollTop + root.clientHeight >= root.scrollHeight - 1) return choose(nodes.at(-1))
    const y = box.top + root.clientHeight * anchor
    let lo = 0, hi = nodes.length - 1
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (nodes[mid].getBoundingClientRect().bottom < y) lo = mid + 1
      else hi = mid
    }
    if (lo && nodes[lo].getBoundingClientRect().top - y > y - nodes[lo-1].getBoundingClientRect().bottom) lo--
    choose(nodes[lo])
  }

  function refresh() {
    if (!root) return
    if (current?.parentElement === root) {
      const box = root.getBoundingClientRect(), rect = current.getBoundingClientRect()
      if (rect.height && rect.bottom > box.top && rect.top < box.bottom) return
    }
    follow()
  }

  function onScroll() {
    if (directedTop === root.scrollTop) return
    directedTop = null
    follow()
  }

  // When the columns reflow, keep the same passage at the same relative
  // height. Let a selected text range drive the existing source sync instead.
  async function keepPosition() {
    if (!root || !current || !window.getSelection()?.isCollapsed) return
    const block = current
    const relativeTop = () => block.getBoundingClientRect().top - root.getBoundingClientRect().top
    const fraction = relativeTop() / Math.max(1, root.clientHeight)
    await nextTick()
    if (!root || current !== block || block.parentElement !== root) return
    root.scrollTop += relativeTop() - fraction * root.clientHeight
    directedTop = root.scrollTop
  }

  // A jump or J/K can intentionally select a block away from the reading line.
  // Ignore the corresponding scroll event, but never disable manual scrolling.
  function aim(node) {
    if (!root) return
    const block = blockOf(node)
    if (!block || block.hasAttribute('data-section-hidden')) return
    directedTop = root.scrollTop
    choose(block)
  }
  function point(event) {
    if (event.button == null || event.button === 0) aim(event.target)
  }
  function selectionChanged() {
    const selection = window.getSelection()
    const across = selection && !selection.isCollapsed && root.contains(selection.anchorNode)
      && blockOf(selection.anchorNode) !== blockOf(selection.focusNode)
    root.toggleAttribute('data-reading-selection', !!across)
  }

  function step(direction) {
    if (!root || !current) return false
    const box = root.getBoundingClientRect()
    const height = root.clientHeight
    const inset = Math.min(36, height * .08)
    const rect = current.getBoundingClientRect()
    const remaining = direction > 0 ? rect.bottom - box.bottom + inset : box.top + inset - rect.top
    if (rect.height > height - 2 * inset && remaining > 1) {
      const delta = direction * Math.min(height * .72, remaining)
      scrollTo(root, root.scrollTop + delta, 175, current)
      return true
    }
    const sibling = direction > 0 ? 'nextElementSibling' : 'previousElementSibling'
    let block = current[sibling]
    while (block && (!block.hasAttribute('data-source-line') || block.hasAttribute('data-section-hidden') || !block.getBoundingClientRect().height)) {
      block = block[sibling]
    }
    if (!block) return true

    const next = block.getBoundingClientRect()
    const available = height - next.height
    const top = available < 2 * inset
      ? (direction > 0 ? inset : available - inset)
      : Math.min(available - inset, Math.max(inset, anchor * height - next.height / 2))
    scrollTo(root, root.scrollTop + next.top - box.top - top, 170, block)
    return true
  }

  watch(() => enabled() && preview.value, (el, _, cleanup) => {
    if (!el) return
    root = el
    observer = new ResizeObserver(refresh)
    observer.observe(el)
    el.addEventListener('scroll', onScroll, { passive: true })
    el.addEventListener('pointerdown', point)
    el.addEventListener('focusin', point)
    el.addEventListener('load', refresh, true)
    document.addEventListener('selectionchange', selectionChanged)
    const selection = window.getSelection()
    if (!selection?.isCollapsed) aim(selection?.anchorNode)
    selectionChanged()
    refresh()
    cleanup(() => {
      el.removeEventListener('scroll', onScroll)
      el.removeEventListener('pointerdown', point)
      el.removeEventListener('focusin', point)
      el.removeEventListener('load', refresh, true)
      document.removeEventListener('selectionchange', selectionChanged)
      observer.disconnect()
      choose(null)
      el.removeAttribute('data-reading-selection')
      directedTop = root = observer = null
    })
  }, { flush:'post' })

  return { refresh, aim, step, keepPosition }
}
