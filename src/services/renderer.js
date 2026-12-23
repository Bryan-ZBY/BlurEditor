import { Renderer } from 'marked'
import katex from 'katex'
import { formula } from './math.js'
import { localFileTarget, sourceTarget } from './sourceLinks.js'
import { prepareTable } from './previewTable.js'
import { markdown } from './structure.js'
import { cleanHtml } from './preview.js'
import { renderCodeBlock } from '../utils/codeBlock.js'

function render(tokens, interactive) {
  const renderer = new Renderer()
  renderer.code = renderCodeBlock
  renderer.link = function(token) {
    // DOMPurify correctly drops drive-letter and file: URLs. Keep them inert
    // and route explicit clicks through the read-only source viewer instead.
    const target = interactive && sourceTarget(token.href)
    if (target) {
      const title = token.title || `${target.path} · 第 ${target.line} 行 · 只读查看`
      const html = Renderer.prototype.link.call(this, { ...token, href:'#', title })
      return html.replace('<a ', '<a data-source-link="' + encodeURIComponent(token.href) + '" ')
    }
    // Preserve other local drive paths for Explorer without navigating the WebView.
    const file = interactive && localFileTarget(token.href)
    if (file?.absolute) {
      const html = Renderer.prototype.link.call(this, { ...token, href:'#', title:token.title || file.path })
      return html.replace('<a ', '<a data-file-link="' + encodeURIComponent(token.href) + '" ')
    }
    return Renderer.prototype.link.call(this, token)
  }
  return markdown.parser(tokens, { ...markdown.defaults, renderer })
}

// Keep raw HTML on the HTML-only sanitization path. Only KaTeX creates
// MathML, which works in the offline reader without additional fonts or JS.
function renderFormulas(fragment) {
  for (const node of fragment.querySelectorAll('span[data-tex]')) {
    node.removeAttribute('data-tex')
    const raw = node.textContent
    const token = formula(raw)
    if (!token || token.raw !== raw || node.childElementCount) continue
    if (token.display) node.classList.add('math-display')
    try {
      katex.render(token.text, node, {
        displayMode: token.display, output: 'mathml', trust: false, maxSize: 20
      })
    } catch {
      node.textContent = raw
    }
  }
}

// Preserve unchanged DOM subtrees, including the SVG, object URLs and fold state.
// Re-lex the document to handle changes to fence boundaries and reference definitions.
const states = new WeakMap()
const checkboxes = new WeakMap()

const alerts = { NOTE:'说明', TIP:'提示', IMPORTANT:'重要', WARNING:'警告', CAUTION:'注意' }
function formatAlert(quote, token) {
  // Only a literal marker on its own first line qualifies. Keep the parsed
  // tokens intact for source navigation, copying and subsequent exports.
  const marker = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\][ \t]*(?:\n|$)/i.exec(token.text)
  const paragraph = quote?.firstElementChild
  const first = paragraph?.firstChild
  if (!marker || paragraph?.tagName !== 'P' || first?.nodeType !== Node.TEXT_NODE ||
      first.data.trim() !== marker[0].trim()) return
  const type = marker[1].toUpperCase()
  if (first.nextSibling?.nodeName === 'BR') first.nextSibling.remove()
  first.remove()
  if (!paragraph.hasChildNodes()) paragraph.remove()
  const title = document.createElement('div')
  title.className = 'alert-title'
  title.textContent = alerts[type]
  quote.dataset.alert = type
  quote.prepend(title)
}

// The document model is an immutable revision owned by the open tab. Keep
// detached nodes for two recent revisions without retaining closed documents.
const parked = new WeakMap()
const recent = []
export function parkPreview(root) {
  const state = states.get(root)
  const last = state?.model.blocks.at(-1)
  if (!state?.editableTasks || !last || last.offset + last.token.raw.length > 2_000_000 ||
      root.getElementsByTagName('*').length > 16000) return
  // Media has editor-specific event handlers and object URLs. Let its new
  // owner rebuild it, even when other blocks from the same file are reused.
  for (const node of root.querySelectorAll('img,.mermaid-source,input:not([type=checkbox]),textarea,select')) {
    let top = node
    while (top.parentNode !== root) top = top.parentNode
    const key = state.keys.get(top)
    if (key) state.pool.delete(key)
  }
  root.replaceChildren()
  states.delete(root)
  parked.set(state.model, state.pool)
  recent.push(new WeakRef(state.model))
  if (recent.length > 2) parked.delete(recent.shift().deref())
}

function takePreview(model) {
  const pool = parked.get(model)
  if (pool) {
    parked.delete(model)
    recent.splice(recent.findIndex(ref => ref.deref() === model), 1)
  }
  return pool
}
export function taskOffset(node) {
  return checkboxes.get(node)
}

function enableTasks(fragment, token) {
  const boxes = fragment.querySelectorAll('input[type=checkbox]')
  const markers = [...token.raw.matchAll(/^[ \t]*(?:[-*+]|\d+[.)])[ \t]+\[([ xX])\](?=\s|$)/gm)]
  const tasks = []
  markdown.walkTokens([token], part => {
    if (part.type === 'list_item' && part.task) tasks.push(part.checked)
  })
  // A raw HTML checkbox or a fenced list example makes the mapping ambiguous.
  if (markers.length !== boxes.length || tasks.length !== boxes.length ||
      tasks.some((checked,i) => checked !== boxes[i].checked || checked !== (markers[i][1] !== ' '))) return
  boxes.forEach((box,i) => {
    checkboxes.set(box, markers[i].index + markers[i][0].length - 2)
    box.disabled = false
    box.setAttribute('aria-label', '切换任务状态')
  })
}

export function updatePreview(root, model, editableTasks = false) {
  const old = states.get(root)
  if (old?.model === model) return
  const interactive = root.classList.contains('preview-content')
  const pool = old && old.definitions === model.definitions ? old.pool :
    (!old && editableTasks && takePreview(model)) || new Map()
  const next = new Map()
  const keys = new WeakMap()
  let cursor = root.firstChild
  for (const block of model.blocks) {
    const key = block.token.type + ':' + block.headings.map((h) => h.id).join(',') + ':' + block.token.raw
    const reusable = pool.get(key)?.pop()
    let nodes = reusable
    const token = block.token
    // A single literal needs no HTML parser. Leave entities, escapes and
    // every other inline construct on the regular sanitized Markdown path.
    if (!nodes && (token.type === 'paragraph' || token.type === 'heading') &&
        token.tokens.length === 1 && token.tokens[0].type === 'text' &&
        token.tokens[0].raw === token.text && !/[&<>\r\n\0]/.test(token.text)) {
      const node = document.createElement(token.type === 'paragraph' ? 'p' : 'h' + token.depth)
      node.textContent = token.text
      if (block.headings.length) node.id = node.dataset.outlineId = block.headings[0].id
      nodes = [node]
    }
    if (!nodes) {
      const template = document.createElement('template')
      template.innerHTML = cleanHtml(render([block.token], interactive), true).trim()
      const fragment = template.content
      renderFormulas(fragment)
      if (token.type === 'blockquote') formatAlert(fragment.firstElementChild,token)
      if (token.type === 'table' && fragment.firstElementChild?.tagName === 'TABLE')
        prepareTable(fragment.firstElementChild, token, interactive)
      if (editableTasks && block.token.type === 'list' && block.kinds.includes('task'))
        enableTasks(fragment, block.token)
      fragment.querySelectorAll('h1,h2,h3,h4,h5,h6').forEach((node, i) => {
        const heading = block.headings[i]
        if (heading) node.id = node.dataset.outlineId = heading.id
      })
      nodes = Array.from(fragment.childNodes)
    }
    if (!next.has(key)) next.set(key, [])
    next.get(key).push(nodes)
    for (const node of nodes) {
      if (node.nodeType === 1) {
        keys.set(node, key)
        // A toggled DOM list may be reused for an identical sibling. Its
        // checked properties must reflect the source of the pooled block.
        if (reusable && editableTasks && block.kinds.includes('task'))
          for (const box of node.querySelectorAll('input[type=checkbox]'))
            if (checkboxes.has(box)) box.checked = box.defaultChecked
        if (node.dataset.sourceLine !== String(block.line)) node.dataset.sourceLine = block.line
        if (node.dataset.offset !== String(block.offset)) node.dataset.offset = block.offset
      }
      if (node === cursor) cursor = cursor.nextSibling
      else root.insertBefore(node, cursor)
    }
  }
  while (cursor) {
    const remove = cursor
    cursor = cursor.nextSibling
    remove.remove()
  }
  for (const nodes of next.values()) nodes.reverse()
  states.set(root, { definitions: model.definitions, pool: next, model, editableTasks, keys })
}

export function documentHtml(model) {
  const root = document.createElement('div')
  updatePreview(root, model)
  return root
}
