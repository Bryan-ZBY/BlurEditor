import { Marked } from 'marked'
import { math, mathBlock } from './math.js'
import { pastedSourceLink } from './sourceLinks.js'

export const markdown = new Marked({
  breaks: true,
  gfm: true,
  extensions: [
    mathBlock, math,
    pastedSourceLink,
    {
      name: 'wikilink',
      level: 'inline',
      start(src) {
        return src.indexOf('[[')
      },
      tokenizer(src) {
        const m = /^\[\[([^\]\n|]+)(?:\|([^\]\n]+))?\]\]/.exec(src)
        if (m) return { type: 'wikilink', raw: m[0], href: m[1].trim(), text: m[2] || m[1] }
      },
      renderer(token) {
        const label = token.text.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
        return '<a href="#" data-wiki="' + encodeURIComponent(token.href) + '">' + label + '</a>'
      }
    }
  ]
})

export function slug(text) {
  return (
    text
      .trim()
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s_-]/gu, '')
      .replace(/[\s-]+/g, '-')
      .replace(/^-|-$/g, '') || 'heading'
  )
}

export function plain(tokens) {
  return tokens
    .map((t) => (t.tokens ? plain(t.tokens) : t.type === 'html' ? '' : t.text || t.raw))
    .join('')
    .replace(
      /&(amp|lt|gt|quot|#39);/g,
      (_, key) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })[key]
    )
}

// Use the same GFM token stream for the outline, rendering, search and link index.
export function parseDocument(source) {
  const tokens = markdown.lexer(source)
  const headings = [],
    links = [],
    blocks = [],
    stack = []
  const used = new Set(),
    counts = new Map()
  let line = 0,
    offset = 0
  for (const token of tokens) {
    const raw = token.raw
    const block = { token, line, offset, headings: [], kinds: [] }
    if (token.type === 'code') block.kinds.push(/^mermaid(?:\s|$)/i.test(token.lang) ? 'chart' : 'code')
    if (token.type === 'table') block.kinds.push('table')
    let cursor = 0
    markdown.walkTokens([token], (t) => {
      if (t.type === 'image' && !block.kinds.includes('image')) block.kinds.push('image')
      if (t.type === 'list_item' && t.task && !block.kinds.includes('task')) block.kinds.push('task')
      if (!['heading', 'link', 'wikilink'].includes(t.type)) return
      const pos = raw.indexOf(t.raw, cursor)
      if (pos >= 0) cursor = pos + (t.type === 'heading' ? 0 : t.raw.length)
      const at = line + (pos > 0 ? raw.slice(0, pos).split('\n').length - 1 : 0)
      if (t.type !== 'heading') {
        if (t.href && !/^[a-z]+:|^[#/]/i.test(t.href))
          links.push({ href: t.href, wiki: t.type === 'wikilink', line: at })
        return
      }
      const text = plain(t.tokens)
      const base = slug(text)
      let n = counts.get(base) || 0
      let id = n ? base + '-' + n : base
      while (used.has(id)) id = base + '-' + ++n
      used.add(id)
      counts.set(base, n + 1)
      while (stack.length && stack.at(-1).level >= t.depth) stack.pop().end = at
      const item = { id, text, line: at, level: t.depth, parent: stack.at(-1)?.id }
      if (stack.length) stack.at(-1).branch = true
      headings.push(item)
      block.headings.push(item)
      stack.push(item)
    })
    if (token.type !== 'space' && token.type !== 'def') blocks.push(block)
    line += raw.split('\n').length - 1
    offset += raw.length
  }
  for (const h of stack) h.end = line + 1
  const definitions = JSON.stringify(tokens.links)
  const references = definitions === '{}' ? [] : tokens.filter(t => t.type === 'def')
  return { blocks, headings, links, definitions, references, source }
}

// Retain only the latest immutable parse per open document. The catalog and
// editor can request the same revision in either order after their debounces.
const revisions = new WeakMap()
export function documentModel(doc, text = doc.content) {
  const last = revisions.get(doc)
  if (last?.text === text) return last.model
  const model = parseDocument(text)
  if (doc.content === text) revisions.set(doc, { text, model })
  return model
}

export function resolveHeading(headings, anchor) {
  return (
    headings.find((h) => h.id === anchor) || headings.find((h) => h.text === anchor || h.id === slug(anchor))
  )
}
