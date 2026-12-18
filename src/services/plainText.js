import { markdown } from './structure.js'

// Strip Markdown syntax by token type, never by deleting punctuation from the
// document. In particular, code, negative numbers and option names are data.
function inline(tokens) {
  return tokens.map(token=>{
    if (token.type==='br') return '\n'
    if (token.type==='html') return /^<br\b/i.test(token.raw) ? '\n' : ''
    if (token.type==='checkbox') return token.raw
    if (token.tokens) return inline(token.tokens)
    return token.text ?? token.raw
  }).join('')
}

function list(token) {
  return token.items.map((item,i)=>{
    const prefix = token.ordered ? (token.start+i)+'. ' : '- '
    const task = item.tokens[0]?.type==='checkbox' ? item.tokens[0].raw : ''
    const text = blocks(task ? item.tokens.slice(1) : item.tokens,'\n')
    return prefix + task + text.replace(/\n/g,'\n'+' '.repeat(prefix.length))
  }).join('\n')
}
function blocks(tokens, separator='\n\n') {
  return tokens.filter(t=>t.type!=='space' && t.type!=='def').map(t=>{
    if (t.type==='code') return t.text
    if (t.type==='list') return list(t)
    if (t.type==='blockquote') return blocks(t.tokens)
    if (t.type==='table') return [t.header,...t.rows]
      .map(row=>row.map(cell=>inline(cell.tokens)).join('\t')).join('\n')
    if (t.type==='hr') return '───'
    return t.tokens ? inline(t.tokens) : (t.text ?? t.raw)
  }).join(separator)
}

export function plainText(source) {
  const text = blocks(markdown.lexer(source))
  return text && source.endsWith('\n') && !text.endsWith('\n') ? text+'\n' : text
}
