import { excerpt, readingRows } from './reading.js'
import { slug } from './structure.js'

// Store short, local anchors rather than a reference to the whole parse tree.
// A selected quote is a snapshot: it may cross multiple rendered blocks.
function hint(block) {
  return block?.token.raw.trimEnd().slice(0,96) ?? null
}

function blockAnchor(blocks, i, heading) {
  return {
    type: blocks[i].token.type, heading,
    before: hint(blocks[i-1]), after: hint(blocks[i+1])
  }
}

export function excerptAnchor(model, line, mode) {
  if (mode === 'selection') return null
  const i = model.blocks.findIndex(b => b.line === line)
  if (i < 0) return null
  const heading = model.headings.findLast(h => h.line <= line)?.id ?? ''
  if (mode !== 'section') return blockAnchor(model.blocks,i,heading)
  const title=model.blocks[i].headings[0]?.text
  const repeated=title != null && model.headings.filter(h=>slug(h.text)===slug(title)).length>1
  return { section:true, heading, title, repeated }
}

function locateBlock(item, model, headings) {
  const { blocks } = model
  const anchor = item.anchor
  const exact = [], nearby = []
  for (let i=0; i<blocks.length; i++) {
    const block = blocks[i]
    if (block.token.type !== anchor.type) continue
    const text = block.token.raw.trimEnd()
    if ((text === item.text || item.text.startsWith(text+'\n\n')) && excerpt([block],model) === item.text) exact.push(i)
    if (hint(blocks[i-1]) === anchor.before && hint(blocks[i+1]) === anchor.after &&
        headings[i] === anchor.heading) nearby.push(i)
  }
  // Never offer a changed replacement based only on the old line number.
  let i=-1
  if (exact.length===1) i=exact[0]
  else if (nearby.length===1 && (!exact.length || exact.includes(nearby[0]))) i=nearby[0]
  if (i<0) return null
  return { line:blocks[i].line, text:excerpt([blocks[i]],model),
    anchor:blockAnchor(blocks,i,headings[i]) }
}

export function reviewExcerpts(items, model) {
  const { blocks } = model
  let heading = '', sections
  const headings = blocks.map(block => {
    if (block.headings.length) heading = block.headings.at(-1).id
    return heading
  })
  return items.map(item => {
    const anchor = item.anchor
    let current=null
    if (!anchor) return {item,current,changed:false}
    if (anchor.section) {
      sections ??= readingRows(model)
      const row = sections.find(row => (row.blocks[0].headings[0]?.id ?? '') === anchor.heading)
      if (row) {
        const text=excerpt(row.blocks,model)
        const ambiguous=anchor.repeated || (anchor.title!=null &&
          model.headings.filter(h=>slug(h.text)===slug(anchor.title)).length>1)
        if (text===item.text || !ambiguous) current = { line:row.line, text, anchor }
      }
    } else current = locateBlock(item,model,headings)
    return { item, current, changed:!!current && current.text!==item.text }
  })
}

export function reviseExcerpt({ item, current, changed }) {
  if (changed) {
    const { text,line,anchor } = item
    return { ...item, ...current, previous:{ text,line,anchor } }
  }
  if (item.previous) return { ...item, ...item.previous, previous:null }
  return item
}
