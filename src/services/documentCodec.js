import iconv from 'iconv-lite'
import { changedLines } from './changes.js'

export const textFile = /\.(md|markdown|txt|mdown|mdx)$/i
export const imageFile = /\.(png|jpe?g|gif|webp|bmp|svg|avif)$/i

export function equalBytes(a, b) {
  return a?.length === b?.length && a.every((v, i) => v === b[i])
}

export function decodeDocument(bytes) {
  if (bytes.includes(0)) throw new Error('可能是二进制或 UTF-16 文件，请先转为 UTF-8。')
  const bom = bytes[0] === 239 && bytes[1] === 187 && bytes[2] === 191
  let encoding = bom ? 'UTF-8 BOM' : 'UTF-8'
  let text
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    if (bom) throw new Error('文件包含损坏的 UTF-8 字节，已停止读取。')
    encoding = 'GB18030'
    text = iconv.decode(bytes, encoding)
    if (!equalBytes(iconv.encode(text, encoding), bytes)) {
      throw new Error('无法无损识别文件编码，请先转为 UTF-8。')
    }
  }
  const eol = text.match(/\r\n|\r|\n/)?.[0] || '\n'
  const content = text.replace(/\r\n?/g, '\n')
  const mixed = eol === '\r\n' ? /(^|[^\r])\n|\r(?!\n)/.test(text)
    : eol === '\n' ? text.includes('\r') : text.includes('\n')
  // Only mixed files need a map. Store one character per break, including CRLF.
  const layout = mixed ? { source: content, codes: text.replace(/[^\r\n]+|\r\n/g, s => s === '\r\n' ? 'B' : '') } : null
  return { content, encoding, eol, layout }
}

function breakCount(text) {
  let count = 0
  for (let i = text.indexOf('\n'); i >= 0; i = text.indexOf('\n', i + 1)) count++
  return count
}

export function lineLayout(content, { layout, eol }) {
  if (!layout || layout.source === content) return layout
  content = content.replace(/\r\n?/g, '\n')
  const { source, codes } = layout
  const fallback = eol === '\r\n' ? 'B' : eol
  const parts = []
  let start = 0
  for (const { oldLine, removed, added } of changedLines(source, content)) {
    const before = breakCount(removed), after = breakCount(added)
    // Preserve corresponding lines of replacements. Only extra lines need a default.
    parts.push(codes.slice(start, oldLine + Math.min(before, after)))
    if (after > before) parts.push(fallback.repeat(after - before))
    start = oldLine + before
  }
  parts.push(codes.slice(start))
  // A bare CR immediately followed by a bare LF would collapse two lines into one.
  const next = parts.join('').replace(/\r\n/g, '\rB')
  if (next.length !== breakCount(content)) throw new Error('无法保留原文换行，已停止写入。')
  return { source: content, codes: next }
}

export function encodeDocument(content, options = {}) {
  const { encoding = 'UTF-8', eol = '\n' } = options
  const layout = lineLayout(content, options)
  let index = 0
  const text = layout ? layout.source.replace(/\n/g, () => {
    const code = layout.codes[index++]
    return code === 'B' ? '\r\n' : code
  }) : content.replace(/\r\n?|\n/g, eol)
  if (encoding === 'GB18030') {
    const data = iconv.encode(text, encoding)
    if (iconv.decode(data, encoding) !== text) throw new Error('存在无法编码的字符，请另存为 UTF-8。')
    return new Uint8Array(data)
  }
  return new TextEncoder().encode((encoding === 'UTF-8 BOM' ? '\uFEFF' : '') + text)
}

export function validName(name) {
  if (!name || /[<>:"/\\|?*\u0000-\u001f]|[ .]$/.test(name) || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name)) {
    throw new Error('名称无效，请检查特殊字符、尾部空格或保留名称。')
  }
  return name
}
