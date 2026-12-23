import { decodeDocument, imageFile } from './documentCodec.js'
import { imageBlob, readSource, localLinkEntry } from './disk.js'
import { linkTarget, sourceTarget } from './sourceLinks.js'
import { resolveHeading } from './structure.js'
import { blockSummary } from './reading.js'
import { highlightLines } from '../utils/codeBlock.js'

export function localImageLink(href) {
  const path = href.split(/[?#]/)[0]
  return !/^(?:[a-z]+:|[/\\])/i.test(path) && imageFile.test(path)
}

function section(model, heading) {
  if (!heading) throw new Error('未找到章节')
  const paragraphs = []
  for (const block of model.blocks) {
    if (block.line <= heading.line) continue
    if (block.line >= heading.end || paragraphs.length >= 8) break
    const text = blockSummary(block)
    if (text) paragraphs.push(text)
  }
  return { kind:'section', title:heading.text, info:'第 ' + (heading.line + 1) + ' 行',
    text:paragraphs.join('\n') || '本节没有正文' }
}

async function sourcePreview(doc, target) {
  const entry = await localLinkEntry(doc.entry, target)
  const file = await readSource(entry, true)
  const title = entry.name
  if (!file) return { kind:'source', title, text:'点击链接后可授权查看此文件。' }
  const { content } = decodeDocument(file.bytes)
  const lines = content.split('\n', 50001)
  if (lines.length > 50000) return { kind:'source', title, text:'文件超过 5 万行，无法预览。' }
  if (target.line > lines.length) return { kind:'source', title, text:'文件只有 ' + lines.length + ' 行。' }
  const end = Math.min(target.end, lines.length)
  const first = Math.max(1, Math.min(target.line - 5, lines.length - 12))
  const sample = lines.slice(first - 1, first + 12).map(s => s.length > 320 ? s.slice(0,320) + '…' : s)
  const { rows } = highlightLines(sample.join('\n'), target.language)
  return {
    kind:'source', title, info:'L' + target.line + (end > target.line ? '–' + end : ''),
    at:target.line - first,
    rows:rows.map((html, i) => ({ html, line:first+i, active:first+i >= target.line && first+i <= end }))
  }
}

export async function previewFor(node, doc, model, catalog) {
  if (node.hasAttribute('data-heading-id'))
    return section(model, model.headings.find(h => h.id === node.dataset.headingId))
  if (node.tagName === 'IMG')
    return { kind:'image', title:node.alt || node.dataset.local || '图片', url:node.src }
  const href = linkTarget(node)
  if (!href) return null
  if (href.startsWith('#')) return section(model, resolveHeading(model.headings, decodeURIComponent(href.slice(1))))
  const target = !node.dataset.wiki && sourceTarget(href)
  if (target) return sourcePreview(doc, target)
  if (/^(?:[a-z][\w+.-]*:|[/\\])/i.test(href)) return null
  if (!node.dataset.wiki && localImageLink(href)) {
    if (!doc.entry) throw new Error('请先保存文档，再预览相对路径图片。')
    const title = decodeURIComponent(href.split(/[?#]/)[0]).split(/[\\/]/).pop()
    return { kind:'image', title, blob:await imageBlob(doc.entry, href) }
  }
  const result = await catalog.resolve(doc, href, !!node.dataset.wiki)
  if (result.choices) return { kind:'document', title:'同名文档，点击选择',
    text:result.choices.slice(0,12).map(entry=>entry.path).join('\n') }
  const title = result.heading ? result.entry.name + ' · ' + result.heading : result.entry.name
  const lines = result.preview.split('\n')
  if (result.heading) lines.shift()
  return { kind:'document', title, info:result.line != null ? '第 ' + (result.line+1) + ' 行' : '',
    text:lines.map(line=>line.trim().replace(/^#{1,6}\s+/, '')).filter(Boolean).join('\n') || (result.heading ? '本节没有正文' : '空文档') }
}
