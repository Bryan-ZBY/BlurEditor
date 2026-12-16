import iconv from 'iconv-lite'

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
  return { content: text.replace(/\r\n?/g, '\n'), encoding, eol }
}

export function encodeDocument(content, { encoding = 'UTF-8', eol = '\n' } = {}) {
  const text = content.replace(/\r\n?|\n/g, eol)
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
