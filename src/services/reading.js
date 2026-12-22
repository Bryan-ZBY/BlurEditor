import { markdown, plain } from './structure.js'

// Keep block boundaries from the full GFM parse, including fenced examples.
export const kinds = { code:'代码', chart:'图表', image:'图片', table:'表格', task:'任务' }
export const peekTypes = ['code','chart','image','table','task']

function codeSummary(token, chart) {
  const label = chart ? kinds.chart : token.lang?.split(/\s+/, 1)[0] || kinds.code
  const [first, second] = token.text.trimStart().split('\n', 2)
  const line = chart && /^(?:flowchart|graph|sequenceDiagram|classDiagram|stateDiagram(?:-v2)?|erDiagram)(?:\s|$)/i.test(first)
    ? second?.trim() || first : first
  return line ? label + ' · ' + line : label
}

export function blockSummary(block) {
  const {token} = block
  const text = token.type === 'table' ? token.header.map(c => plain(c.tokens)).join(' · ')
    : token.type === 'code' ? codeSummary(token, block.kinds.includes('chart'))
    : block.kinds.length ? block.kinds.map(k => kinds[k]).join(' · ')
    : token.tokens ? plain(token.tokens)
    : token.items ? plain(token.items[0].tokens)
    : token.text || token.raw
  return text.trim().slice(0,160)
}

export function readingRows(model, kind = '') {
  let section
  const rows = []
  for (const block of model.blocks) {
    const heading = block.token.type === 'heading' && block.headings[0]
    if (!section || heading) {
      section = {
        line: block.line, title: heading?.text || '文档开头',
        level: heading?.level || 1, blocks: [], summary: ''
      }
      if (!kind) rows.push(section)
    }
    if (kind && !block.kinds.includes(kind)) continue
    if (kind) {
      rows.push({ title: section.title, line: block.line, blocks: [block], summary: '', level: 1 })
      continue
    }
    section.blocks.push(block)
    if (!heading && !section.summary) section.summary = blockSummary(block)
  }
  return rows
}

// A Marked block's raw text doesn't necessarily contain the blank lines
// separating it from its neighbours. Copy the original contiguous range.
export function excerpt(blocks, model) {
  const last = blocks.at(-1)
  if (!last) return ''
  const text = model.source.slice(blocks[0].offset, last.offset + last.token.raw.length).trimEnd()
  if (!model.references.length) return text
  const used = new Set()
  markdown.walkTokens(blocks.map(b=>b.token), t=>{
    if (!['link','image'].includes(t.type) || !t.raw.endsWith(']')) return
    const label = t.raw.match(/\[([^\]]*)\]$/)?.[1] || t.text
    used.add(label.trim().replace(/\s+/g,' ').toLowerCase())
  })
  const definitions = model.references.filter(t=>used.has(t.tag) && !text.includes(t.raw.trimEnd()))
  return [text, ...definitions.map(t=>t.raw.trimEnd())].join('\n\n')
}

export function quoteSelection(text) {
  return text.replace(/[!"#$%&'()*+,./:;<=>?@\[\\\]^_`{|}~-]/g, '\\$&').replace(/^/gm, '> ')
}

export function collectNotes(items) {
  const ranges = []
  const definitions = new Map()
  let text = '# 我的摘录\n'
  for (const item of items) {
    if (item.text.includes(']:')) {
      for (const [key,def] of Object.entries(markdown.lexer(item.text).links)) {
        const old=definitions.get(key)
        if (old && (old.href!==def.href || old.title!==def.title))
          throw new Error('摘录中的引用 ['+key+'] 指向不同目标，请分开导出或修改引用名。')
        definitions.set(key,def)
      }
    }
    const name = item.name.replace(/[\\`*_{}[\]()<>#+!|]/g, '\\$&')
    text += '\n## ' + name + ' · 第 ' + (item.line + 1) + ' 行\n\n'
    ranges.push({ offset: text.length, entry: item.entry })
    text += item.text + '\n'
  }
  return { text, ranges }
}
