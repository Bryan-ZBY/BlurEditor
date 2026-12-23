import languages from './sourceLanguages.json' with { type: 'json' }

export function linkTarget(a) {
  try {
    if (a.dataset.sourceLink) {
      const href = decodeURIComponent(a.dataset.sourceLink)
      if (sourceTarget(href)) return href
    }
    if (a.dataset.fileLink) {
      const href = decodeURIComponent(a.dataset.fileLink)
      if (localFileTarget(href)?.absolute) return href
    }
    return a.dataset.wiki ? decodeURIComponent(a.dataset.wiki) : a.getAttribute('href') || ''
  } catch {
    return ''
  }
}

// Split before decoding so an encoded # in the file name survives.
export function localFileTarget(href) {
  if (!href) return null
  let path
  try {
    path = decodeURIComponent(href.split(/[?#]/, 1)[0]).replaceAll('\\', '/')
  } catch {
    return null
  }
  path = path.replace(/^(?:file:\/\/)?\/(?=[a-z]:\/)/i, '')
  const absolute = /^[a-z]:\/(?!\/)/i.test(path)
  const rest = absolute ? path.slice(3) : path
  if (!rest || rest.startsWith('/') || /[:<>"|?*\u0000-\u001f]/.test(rest)) return null
  return { path, absolute }
}

// Parse only local code destinations. Never treat a URL host as a disk path.
export function sourceTarget(href) {
  const match = /^([^?#]+)(?:#L([1-9]\d*)(?:-L?([1-9]\d*))?)?$/i.exec(href)
  if (!match) return null
  const file = localFileTarget(match[1])
  if (!file) return null
  const { path, absolute } = file
  const ext = /\.([a-z0-9]+)$/i.exec(path)?.[1].toLowerCase()
  if (!Object.hasOwn(languages, ext)) return null
  const line = Number(match[2] || 1), end = Number(match[3] || line)
  if (!Number.isSafeInteger(end) || end < line) return null
  return { path, absolute, language: languages[ext], line, end }
}

// Some pasted links have an escaped opening parenthesis or unquoted spaces.
// Let Marked handle ordinary links, titles, inline formatting and code spans.
export const pastedSourceLink = {
  name: 'pastedSourceLink',
  level: 'inline',
  tokenizer(src) {
    const m = /^\[([^\]\n]+)\](\\?)\(((?:[^()\n]|\([^()\n]*\))+)\)/.exec(src)
    if (!m || (!m[2] && !m[3].includes(' '))) return
    const file = localFileTarget(m[3])
    if (!file || !/\.[^/.\s]+$/.test(file.path) || /\s+(?:".*"|'.*'|\(.*\))$/.test(m[3])) return
    return { type:'link', raw:m[0], text:m[1], href:m[3], tokens:this.lexer.inlineTokens(m[1]) }
  }
}
