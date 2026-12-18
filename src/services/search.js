import { Fzf } from 'fzf'
import { pinyin } from 'pinyin-pro'
import { markdown, parseDocument } from './structure.js'

export function searchable(text) {
  if (!/[\u3400-\u9fff]/.test(text)) return text
  return text + ' ' + pinyin(text, { pattern: 'first', toneType: 'none', separator: '' })
}
export function fuzzy(items, query, selector = (item) => item.key, limit = 20) {
  if (!query) return items.slice(0, limit)
  return new Fzf(items, { selector, limit }).find(query).map((hit) => hit.item)
}
// Index the same GFM tokens as the reader. Source-like examples in code
// fences, escaped markup and completed tasks must not become search hits.
function indexFeatures(blocks, lines) {
  const hits = { 'is:todo': [], 'has:image': [], 'has:mermaid': [] }
  for (const block of blocks) {
    if (!block.kinds.length || block.token.type === 'code' && !block.kinds.includes('chart')) continue
    let line = block.line, start = 0
    const raw = block.token.raw
    let cursor = 0, newline = raw.indexOf('\n')
    markdown.walkTokens([block.token], token => {
      const kind = token.type === 'image' ? 'has:image'
        : token.type === 'list_item' && token.task && !token.checked ? 'is:todo'
        : token.type === 'code' && /^mermaid(?:\s|$)/i.test(token.lang) ? 'has:mermaid' : null
      if (!kind && !['codespan','code','escape','html'].includes(token.type)) return
      const first = token.raw.split('\n',1)[0]
      const pos = raw.indexOf(first,cursor)
      if (pos < 0) return
      const marker = kind === 'is:todo' ? first.match(/^.*?\[ \]/)?.[0]
        : kind === 'has:image' ? first.match(/^!\[[^\]]*\]\(?/)?.[0] : first
      cursor = pos + (kind ? (marker || first).length : token.raw.length)
      if (!kind) return
      while (newline >= 0 && newline < pos) {
        line++
        start = newline+1
        newline = raw.indexOf('\n',start)
      }
      const column = pos - start, text = lines[line]
      const query = (marker || first).slice(0,80)
      hits[kind].push({ line, column, query, before:text.slice(Math.max(0,column-20),column),
        after:text.slice(column+query.length,column+query.length+52) })
    })
  }
  return hits
}
export function summarize(content, entry, { headings, links, blocks } = parseDocument(content)) {
  const lines = content.split('\n')
  return {
    entry,
    name: entry.name,
    key: searchable(entry.name),
    features: indexFeatures(blocks,lines),
    headings: headings.map((h) => ({ ...h, key: searchable(h.text) })),
    links: links.map((link) => ({ ...link, preview: lines[link.line]?.trim().slice(0, 100) }))
  }
}

export function queryOptions(term, regex = false) {
  const query = term.trim()
  if (regex) return { kind: 'regex', term: query }
  const special = /^(file:|path:|ext:|#|>|:|has:|is:)(.*)$/i.exec(query)
  if (special) return { kind: special[1].toLowerCase(), term: special[2].trim() }
  return query.startsWith('"') && query.endsWith('"')
    ? { kind: 'exact', term: query.slice(1, -1) }
    : { kind: 'all', term: query }
}

export function resolvePath(from, href, wiki, entries) {
  const value = decodeURIComponent(href.split(/[?#]/)[0]).replaceAll('\\', '/')
  const normalize = (v) => v.replaceAll('\\', '/').toLowerCase()
  if (!value || value.startsWith('/') || value.includes(':')) return []
  const target = wiki && !/\.(md|txt|markdown|mdown|mdx)$/i.test(value) ? value + '.md' : value
  const parts = normalize(from).split('/').slice(0, -1)
  for (const part of target.split('/')) {
    if (part === '..') parts.pop()
    else if (part && part !== '.') parts.push(part.toLowerCase())
  }
  const local = entries.filter((e) => normalize(e.path) === parts.join('/'))
  if (local.length || !wiki || target.startsWith('.')) return local
  return entries.filter((e) => normalize(e.path).endsWith('/' + normalize(target)))
}

// A completion must round-trip through the same resolver used by preview
// and navigation. A basename can otherwise silently pick a nearer namesake.
export function wikiPath(from, target, entries) {
  const encode = name => name.replace(/[%#?\[\]|]/g, c=>encodeURIComponent(c))
  const short = name => /\.(md|markdown|mdown|mdx|txt)\.md$/i.test(name)
    ? encode(name) : encode(name.replace(/\.md$/i,''))
  const name = short(target.name)
  const matches = resolvePath(from,name,true,entries)
  if (matches.length===1 && matches[0]===target) return name
  const base = from.split(/[\\/]/).slice(0,-1)
  const parts = target.path.split(/[\\/]/)
  parts.pop()
  if (!base.length || base[0]!==parts[0]) return [...parts.slice(1).map(encode),name].join('/')
  let common=0
  while (common<base.length && base[common]===parts[common]) common++
  const prefix=base.length>common ? '../'.repeat(base.length-common) : './'
  return prefix + [...parts.slice(common).map(encode),name].join('/')
}

export function findMatches(content, kind, term, sensitive = false, limit = 5000, features) {
  if (kind === 'is:' || kind === 'has:') {
    const index = features ?? indexFeatures(parseDocument(content).blocks, content.split('\n'))
    return (index[kind + term.toLowerCase()] || []).slice(0,limit)
  }
  return findTextMatches(content,kind,term,sensitive,limit)
}

// Self-contained so the regular expression worker can run in a single HTML file.
export function findTextMatches(content, kind, term, sensitive, limit) {
  let regex
  if (kind === 'regex') regex = new RegExp(term, sensitive ? 'gu' : 'giu')
  else if (kind === 'all' || kind === 'exact') {
    if (!term) return []
    regex = new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), sensitive ? 'gu' : 'giu')
  } else return []
  const hits = []
  let line = 0
  for (const text of content.split('\n')) {
    for (const m of text.matchAll(regex)) {
      if (!m[0]) continue
      const column = m.index
      hits.push({
        line,
        column,
        before: text.slice(Math.max(0, column - 20), column),
        query: m[0],
        after: text.slice(column + m[0].length, column + m[0].length + 52)
      })
      if (hits.length >= limit) return hits
    }
    line++
  }
  return hits
}
