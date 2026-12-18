import { nextTick, onBeforeUnmount, watch } from 'vue'

// Use the same wrapping as the textarea. A logical line can occupy many screen rows.
function makeRuler(input) {
  const mirror = document.createElement('div')
  mirror.setAttribute('aria-hidden', 'true')
  const text = document.createTextNode(input.value + '\u200b')
  mirror.append(text)
  document.body.append(mirror)
  const range = document.createRange()
  const css = getComputedStyle(input)
  Object.assign(mirror.style, {
    position: 'fixed', top: '0', left: '0', visibility: 'hidden', pointerEvents: 'none',
    boxSizing: 'border-box', width: input.clientWidth + 'px', padding: css.padding,
    font: css.font, lineHeight: css.lineHeight, letterSpacing: css.letterSpacing,
    tabSize: css.tabSize, whiteSpace: 'pre-wrap', overflowWrap: 'break-word',
    wordBreak: css.wordBreak, wordSpacing: css.wordSpacing, textIndent: css.textIndent
  })
  const tops = new Map()
  function top(offset) {
    if (!tops.has(offset)) {
      range.setStart(text, Math.min(text.length - 1, offset))
      range.collapse(true)
      tops.set(offset, range.getBoundingClientRect().top)
    }
    return tops.get(offset)
  }
  return { top, remove: () => mirror.remove() }
}

export function useBlockScroll(props, previewRef, splitRef, source, revealSection) {
  let ruler, layout, lastInput, previousText, nodes = [], allNodes = []
  const expected = new WeakMap()

  function reset() {
    ruler?.remove()
    lastInput = previousText = ruler = null
    nodes = allNodes = []
  }
  onBeforeUnmount(reset)
  watch(() => props.isPreviewMode, reset, {flush:'post'})

  function measure(input, offset) {
    const css = getComputedStyle(input)
    const key = [input.clientWidth, css.font, css.lineHeight, css.padding].join('/')
    if (lastInput !== input || previousText !== props.content || layout !== key) {
      ruler?.remove()
      ruler = makeRuler(input)
      layout = key
      lastInput = input
      previousText = props.content
    }
    return ruler.top(offset)
  }

  function refreshBlocks(folded) {
    allNodes = Array.from(previewRef.value?.children || []).filter(n => n.dataset.offset != null)
    // Source lookups include hidden blocks. Geometry lookups must stay monotonic.
    nodes = folded ? allNodes.filter(n => !n.hasAttribute('data-section-hidden')) : allNodes
  }

  function blockBefore(key, value) {
    let lo = 0, hi = allNodes.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (Number(allNodes[mid].dataset[key]) <= value) lo = mid + 1
      else hi = mid
    }
    return allNodes[lo - 1]
  }
  const blockAtLine = line => blockBefore('sourceLine', line)

  function blockAtHeight(y) {
    let lo = 0, hi = nodes.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (nodes[mid].getBoundingClientRect().bottom < y) lo = mid + 1
      else hi = mid
    }
    return nodes[Math.min(lo, nodes.length - 1)]
  }

  function put(el, top) {
    el.scrollTop = top
    expected.set(el, el.scrollTop)
  }

  function previewTop(el, node) {
    return node.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop
  }

  // Interpolate between the two surrounding Markdown blocks, including tall tables and images.
  function sync(from, force = false) {
    const preview = previewRef.value, input = splitRef.value
    if (!preview || !input?.clientWidth || !nodes.length || source.value !== props.content) return
    const programmed = expected.get(from)
    expected.delete(from)
    if (!force && programmed === from.scrollTop) return
    const to = from === preview ? input : preview
    const max = el => Math.max(0, el.scrollHeight - el.clientHeight)
    if (!max(from)) return
    if (from.scrollTop <= 0 || from.scrollTop >= max(from) - 1)
      return put(to, from.scrollTop <= 0 ? 0 : max(to))
    function pos(el, i) {
      if (i < 0) return 0
      if (i >= nodes.length) return el.scrollHeight
      return el === input ? measure(input, Number(nodes[i].dataset.offset)) : previewTop(preview, nodes[i])
    }
    const y = from.scrollTop + from.clientHeight * 0.25
    let lo = -1, hi = nodes.length
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1
      if (pos(from, mid) <= y) lo = mid
      else hi = mid
    }
    const start = pos(from, lo)
    const t = (y - start) / Math.max(1, pos(from, hi) - start)
    const target = pos(to, lo)
    put(to, target + t * (pos(to, hi) - target) - to.clientHeight * 0.25)
  }

  function reveal(input, offset) {
    const preview = previewRef.value
    put(input, measure(input, offset) - input.clientHeight * 0.25)
    if (preview && input === splitRef.value) {
      const block = blockBefore('offset', offset)
      revealSection(block)
      if (block) put(preview, previewTop(preview, block) - preview.clientHeight * 0.25)
    }
  }

  // Pin the paragraph under the reader's eyes while the columns change width.
  watch(() => props.isFullscreenPreview, full => {
    const el = previewRef.value
    if (!el || !props.isPreviewMode) return
    const y = el.getBoundingClientRect().top + el.clientHeight * 0.25
    const anchor = blockAtHeight(y)
    const before = anchor?.getBoundingClientRect().top
    nextTick(() => {
      if (anchor?.isConnected && el.scrollTop > 0)
        put(el, el.scrollTop + anchor.getBoundingClientRect().top - before)
      if (full) {
        ruler?.remove()
        ruler = lastInput = previousText = null
      } else sync(el, true)
    })
  })
  return { sync, reveal, refreshBlocks, blockAtLine, blockAtHeight, get blocks() { return nodes } }
}
