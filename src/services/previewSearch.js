import { visibleBlock } from './sectionFolds.js'

// Text can cross an emphasis or syntax span, but never a cell, line or button.
// Keep per-run offsets instead of creating one DOM object per occurrence.
const boundary = 'p,div,li,td,th,pre,blockquote,h1,h2,h3,h4,h5,h6,.code-row'
const skip = 'script,style,button,svg,math,[hidden],.code-block-header,.folded pre,.mermaid-wrapper,.guide-actions,.resume'
const budget = 240

export function searchPreview(root, query, staticPage = false, scope = 'mdv') {
  const regex = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi')
  const groups = [], blocks = new Map()
  let count = 0

  function record(block, nodes, text) {
    regex.lastIndex = 0
    const positions = []
    for (let match; (match = regex.exec(text));) positions.push(match.index)
    if (!positions.length) return
    if (!blocks.has(block)) blocks.set(block, count)
    groups.push({ block, nodes, positions, index: count })
    count += positions.length
  }
  for (const block of root.children) {
    if (!query || !block.hasAttribute('data-source-line') || block.matches(skip)) continue
    if (block.childElementCount === 0 && block.childNodes.length === 1 && block.firstChild.nodeType === 3) {
      record(block, [block.firstChild], block.firstChild.data)
      continue
    }
    let nodes = [], text = ''
    function flush() {
      if (text) record(block, nodes, text)
      nodes = []
      text = ''
    }
    function walk(el) {
      for (const child of el.childNodes) {
        if (child.nodeType === 3) {
          if (child.data) {
            nodes.push(child)
            text += child.data
          }
        } else if (child.nodeType === 1) {
          if (child.matches(skip + ',br,img,input')) { flush(); continue }
          const separate = child.matches(boundary)
          if (separate) flush()
          walk(child)
          if (separate) flush()
        }
      }
    }
    walk(block)
    flush()
  }

  function groupAt(index) {
    let lo = 0, hi = groups.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (groups[mid].index <= index) lo = mid + 1
      else hi = mid
    }
    return groups[lo - 1]
  }

  function parts(index) {
    const { nodes, positions, index: start } = groupAt(index)
    let at = positions[index - start], remaining = query.length
    const spans = []
    for (const node of nodes) {
      if (at < node.length) {
        const length = Math.min(remaining, node.length - at)
        spans.push({ node, from: at, to: at + length })
        remaining -= length
        if (!remaining) break
        at = 0
      } else at -= node.length
    }
    return spans
  }

  // Keep ordinary searches accessible as real marks. For large result sets only
  // paint a window around the viewport and an independent active range.
  const useRanges = !staticPage && count > budget && CSS.highlights && window.Highlight
  const marks = new Map(), originals = new Map()
  let active = -1, first = -1, frame = 0
  function rangeAt(i) {
    const spans = parts(i)
    const r = document.createRange()
    r.setStart(spans[0].node, spans[0].from)
    r.setEnd(spans.at(-1).node, spans.at(-1).to)
    return r
  }
  function restore() {
    for (const [node, pieces] of originals) {
      pieces[0].replaceWith(node)
      for (let i = 1; i < pieces.length; i++) pieces[i].remove()
    }
    originals.clear()
    marks.clear()
  }
  function paint(start) {
    if (start === first) return
    first = start
    const end = Math.min(start + budget, count)
    if (useRanges) {
      const ranges = new Highlight()
      for (let i = start; i < end; i++) ranges.add(rangeAt(i))
      CSS.highlights.set(scope + '-results', ranges)
      return
    }
    restore()
    const edits = new Map()
    for (let i = start; i < end; i++) {
      const list = []
      marks.set(i, list)
      for (const { node, from, to } of parts(i)) {
        if (!edits.has(node)) edits.set(node, [])
        const mark = document.createElement('mark')
        mark.className = 'preview-search-mark'
        mark.textContent = node.data.slice(from, to)
        list.push(mark)
        edits.get(node).push({ from, to, mark })
      }
    }
    for (const [node, changes] of edits) {
      const pieces = []
      let offset = 0
      for (const { from, to, mark } of changes) {
        if (offset < from) pieces.push(document.createTextNode(node.data.slice(offset, from)))
        pieces.push(mark)
        offset = to
      }
      if (offset < node.length) pieces.push(document.createTextNode(node.data.slice(offset)))
      originals.set(node, pieces)
      node.replaceWith(...pieces)
    }
  }
  function follow() {
    if (!useRanges || frame) return
    frame = requestAnimationFrame(() => {
      frame = 0
      let lo = 0, hi = groups.length
      const top = root.getBoundingClientRect().top
      while (lo < hi) {
        const mid = (lo + hi) >> 1
        if (visibleBlock(groups[mid].block).getBoundingClientRect().bottom < top) lo = mid + 1
        else hi = mid
      }
      const index = groups[Math.min(lo, groups.length - 1)].index
      if (index < first || index >= first + budget / 2) paint(Math.max(0, index - 32))
    })
  }
  function select(index) {
    if (first < 0 || index < first || index >= first + budget) paint(Math.max(0, index - 32))
    if (useRanges) {
      const range = rangeAt(index)
      const highlight = new Highlight(range)
      highlight.priority = 1
      CSS.highlights.set(scope + '-current', highlight)
      return { target: range.startContainer.parentElement, range }
    }
    marks.get(active)?.forEach(m => m.classList.remove('preview-search-current'))
    marks.get(index).forEach(m => m.classList.add('preview-search-current'))
    active = index
    return { target: marks.get(index)[0] }
  }
  function dispose() {
    cancelAnimationFrame(frame)
    if (useRanges) {
      CSS.highlights.delete(scope + '-results')
      CSS.highlights.delete(scope + '-current')
    }
    restore()
  }
  if (staticPage) paint(0)
  return { count, blocks, select, follow, dispose }
}
