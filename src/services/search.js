import { Fzf } from 'fzf'
import { pinyin } from 'pinyin-pro'
import { parseDocument } from './structure.js'

export function searchable(text) {
  if (!/[\u3400-\u9fff]/.test(text)) return text
  return text + ' ' + pinyin(text, { pattern: 'first', toneType: 'none', separator: '' })
}
export function fuzzy(items, query, selector = (item) => item.key, limit = 20) {
  if (!query) return items.slice(0, limit)
  return new Fzf(items, { selector, limit }).find(query).map((hit) => hit.item)
}
export function summarize(content, entry, { headings, links } = parseDocument(content)) {
  const lines = content.split('\n')
  return {
    entry,
    name: entry.name,
    key: searchable(entry.name),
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

export function findMatches(content, kind, term, sensitive = false, limit = 5000) {
  let regex
  if (kind === 'regex') regex = new RegExp(term, sensitive ? 'gu' : 'giu')
  else if (kind === 'is:' && term === 'todo') regex = /^\s*[-*+]\s+\[ \]/gu
  else if (kind === 'has:' && term === 'mermaid') regex = /^\s*(?:\x60{3,}|~{3,})\s*mermaid\b/giu
  else if (kind === 'has:' && term === 'image') regex = /!\[[^\]]*\]\(/gu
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
