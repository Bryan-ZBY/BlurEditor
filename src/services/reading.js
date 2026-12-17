import { plain } from './structure.js'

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
    if (!heading && !section.summary) {
      const token = block.token
      const text = token.type === 'table' ? token.header.map(c => plain(c.tokens)).join(' · ')
        : token.type === 'code' ? codeSummary(token, block.kinds.includes('chart'))
        : block.kinds.length ? block.kinds.map(k => kinds[k]).join(' · ')
        : token.tokens ? plain(token.tokens)
        : token.items ? plain(token.items[0].tokens)
        : token.text || token.raw
      section.summary = text.trim().slice(0, 160)
    }
  }
  return rows
}

export function excerpt(blocks) {
  return blocks.map(block => block.token.raw).join('').trimEnd()
}

export function quoteSelection(text) {
  return text.replace(/[!"#$%&'()*+,./:;<=>?@\[\\\]^_`{|}~-]/g, '\\$&').replace(/^/gm, '> ')
}

export function collectNotes(items) {
  const ranges = []
  let text = '# 我的摘录\n'
  for (const item of items) {
    const name = item.name.replace(/[\\`*_{}[\]()<>#+!|]/g, '\\$&')
    text += '\n## ' + name + ' · 第 ' + (item.line + 1) + ' 行\n\n'
    ranges.push({ offset: text.length, entry: item.entry })
    text += item.text + '\n'
  }
  return { text, ranges }
}
