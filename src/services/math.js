const delimiters = { '\\[':'\\]', '\\(':'\\)', '$$':'$$', '\\\\[':'\\\\]' }

// Read TeX before Marked consumes backslash escapes, emphasis and hard breaks.
export function formula(src) {
  const pasted = src.startsWith('\\\\[\\\n')
  const open = pasted ? '\\\\[' : src.slice(0, 2)
  const close = delimiters[open]
  if (!close) return
  const end = src.indexOf(close, open.length)
  if (end < 0) return
  let text = src.slice(open.length, end)
  if (/\n[ \t]*(?:\n|`{3}|~{3})/.test(text) || (open !== '$$' && text.includes('\n' + open))) return
  // Some clipboard Markdown doubles the brackets and escapes every line
  // ending. Only undo that layer here, preserving normal TeX \_ and \\.
  if (pasted) text = text.replace(/(?<!\\)\\\n/g, '\n').replaceAll('\\_', '_')
  text = text.trim()
  if (text) return { type:'math', raw:src.slice(0, end + close.length), text, display:open !== '\\(' }
}

export const math = {
  name: 'math',
  level: 'inline',
  start(src) {
    return src.indexOf('$$')
  },
  tokenizer(src) {
    // Marked also parses image alt text with its inline link lexer.
    if (this.lexer.state.inRawBlock || this.lexer.state.inLink) return
    return formula(src)
  },
  renderer({ raw }) {
    // Keep the original literal as the fallback if the expression is invalid.
    return '<span data-tex>' + raw.trimEnd().replaceAll('&', '&amp;').replaceAll('<', '&lt;') + '</span>'
  }
}

export const mathBlock = {
  name: 'mathBlock',
  level: 'block',
  start(src) {
    const next = /\n([ \t]*\n|\\\[|\$\$)/.exec(src)
    if (next && next[1].trim()) return next.index
  },
  tokenizer(src) {
    if (!src.startsWith('\\[') && !src.startsWith('$$')) return
    const token = formula(src)
    if (token && /^[ \t]*(?:\n|$)/.test(src.slice(token.raw.length))) return token
  }
}
