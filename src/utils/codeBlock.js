import hljs from 'highlight.js'

// Highlight the whole file first so multiline comments and strings keep their
// state. Each row must then stand alone for folding, search and line anchors.
export function highlightLines(text, id) {
  const language = id !== 'mermaid' && hljs.getLanguage(id)
  const highlighted = language
    ? hljs.highlight(text, { language: id }).value
    : text.replaceAll('&','&amp;').replaceAll('<','&lt;')
  const name = language?.name
  const label = !name || name.includes(',') || id === 'jsx' || id === 'tsx'
    ? id.toUpperCase()
    : name
  const rows = []
  const stack = []
  // Keep syntax spans balanced when a highlighted string or comment spans lines.
  for (const line of highlighted.split('\n')) {
    const prefix = stack.join('')
    for (const m of line.matchAll(/<span [^>]*>|<\/span>/g)) {
      if (m[0] === '</span>') stack.pop()
      else stack.push(m[0])
    }
    rows.push(prefix + line + '</span>'.repeat(stack.length))
  }
  return { label, rows }
}

function escapeHtml(value) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
}

// Fence info is display metadata only. Keep quoted filenames (including braces)
// separate from line ranges, and never expand a range beyond the actual source.
function fenceInfo(info, count) {
  let filename = ''
  const emphasis = new Uint8Array(count)
  const options = /(?:^|\s)(?:(filename|title|file|highlight)=(?:"([^"]*)"|'([^']*)'|([^\s"']+))|\{([\d,\s-]+)\})/gi
  for (const [, key, quoted, single, bare, braces] of info.matchAll(options)) {
    const value = quoted ?? single ?? bare ?? braces
    if (key && key.toLowerCase() !== 'highlight') {
      filename = value
      continue
    }
    for (const part of value.split(',')) {
      const range = /^(\d+)(?:\s*-\s*(\d+))?$/.exec(part.trim())
      if (!range) continue
      const start = Number(range[1]), end = Number(range[2] ?? range[1])
      if (start > 0 && start <= end) emphasis.fill(1, start - 1, end)
    }
  }
  return { filename:escapeHtml(filename), emphasis }
}

// Both the reader and the standalone HTML export pass this markup through cleanHtml.
export function renderCodeBlock({ text, lang }) {
  const info = lang?.trim() || ''
  const token = info.split(/\s+/, 1)[0]
  const id = /^[\w.+#-]+$/.test(token) ? token.toLowerCase() : 'text'
  const { label, rows } = highlightLines(text, id)
  const mermaid = id === 'mermaid'
  const { filename, emphasis } = fenceInfo(info, rows.length)
  const lines = rows.map((line, i) =>
    `<span class="code-row${emphasis[i] ? ' code-emphasis' : ''}">${line}</span>`).join('\n')
  const name = filename ? `<span class="code-filename" data-tip="${filename}">${filename}</span>` : ''
  return `
    <div class="code-block-wrapper${mermaid ? ' mermaid-source' : ''}" data-lang="${id}"${mermaid ? ` data-raw="${encodeURIComponent(text)}"` : ''}>
      <div class="code-block-header">
        <button type="button" class="code-language" data-code-action="fold" aria-expanded="true" data-tip="折叠或展开代码 · ${rows.length} 行">
          <span class="code-label">${escapeHtml(label)}</span>${name}
        </button>
        <span class="code-count">${rows.length} 行</span>
        <button type="button" class="code-range" data-code-action="clear" data-tip="清除选行" hidden></button>
        <div class="code-actions">
          <button type="button" data-code-action="numbers" data-tip="显示行号，单击选行，Shift 单击连续选择" aria-pressed="false">行号</button>
          <button type="button" data-code-action="wrap" data-tip="自动换行" aria-pressed="true">换行</button>
          <button class="copy-btn" type="button" data-code-action="copy" data-tip="复制全部代码" aria-live="polite">复制</button>
          <button class="code-expand" type="button" data-code-action="fullscreen" aria-label="全屏查看代码" aria-haspopup="dialog" data-tip="全屏查看代码"></button>
        </div>
      </div>
      <pre><code class="hljs language-${id}">${lines}</code></pre>
    </div>
  `
}
