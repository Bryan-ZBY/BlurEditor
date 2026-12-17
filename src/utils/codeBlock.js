import hljs from 'highlight.js'

// Both the reader and the standalone HTML export pass this markup through cleanHtml.
export function renderCodeBlock({ text, lang }) {
  const token = lang?.trim().split(/\s+/, 1)[0] || 'text'
  const id = /^[\w.+#-]+$/.test(token) ? token.toLowerCase() : 'text'
  const language = id !== 'mermaid' && hljs.getLanguage(id)
  const highlighted = language
    ? hljs.highlight(text, { language: id }).value
    : text.replaceAll('&','&amp;').replaceAll('<','&lt;')
  const name = language?.name
  const label = !name || name.includes(',') || id === 'jsx' || id === 'tsx'
    ? id.toUpperCase()
    : name
  const mermaid = id === 'mermaid'

  const rows = []
  let stack = []
  // Keep syntax spans balanced when a highlighted string or comment spans lines.
  for (const line of highlighted.split('\n')) {
    const prefix = stack.join('')
    for (const m of line.matchAll(/<span [^>]*>|<\/span>/g)) {
      if (m[0] === '</span>') stack.pop()
      else stack.push(m[0])
    }
    rows.push('<span class="code-row">' + prefix + line + '</span>'.repeat(stack.length+1))
  }
  return `
    <div class="code-block-wrapper${mermaid ? ' mermaid-source' : ''}" data-lang="${id}"${mermaid ? ` data-raw="${encodeURIComponent(text)}"` : ''}>
      <div class="code-block-header">
        <button type="button" class="code-language" data-code-action="fold" aria-expanded="true" data-lines="${rows.length} 行" title="折叠或展开代码 · ${rows.length} 行">${label}</button>
        <button type="button" data-code-action="numbers" aria-pressed="false">行号</button>
        <button type="button" data-code-action="wrap" aria-pressed="true">换行</button>
        <button class="copy-btn" type="button" aria-live="polite">复制</button>
      </div>
      <pre><code class="hljs language-${id}">${rows.join('\n')}</code></pre>
    </div>
  `
}

// Keep this function self-contained. The HTML export embeds it without the app runtime.
export async function copyCode(button) {
  const code = button.closest('.code-block-wrapper')?.querySelector('pre code')
  if (!code) return
  try {
    await navigator.clipboard.writeText(code.textContent)
    button.dataset.state = 'copied'
    button.textContent = '已复制'
  } catch {
    button.dataset.state = 'error'
    button.textContent = '复制失败'
  }
  clearTimeout(button.copyTimer)
  button.copyTimer = setTimeout(() => {
    delete button.dataset.state
    button.textContent = '复制'
  }, 1800)
}

export function toggleCode(button) {
  const wrapper = button.closest('.code-block-wrapper')
  const action = button.dataset.codeAction
  if (!wrapper) return
  if (action === 'fold') {
    const folded = wrapper.classList.toggle('folded')
    button.setAttribute('aria-expanded',String(!folded))
  } else if (action === 'numbers' || action === 'wrap') {
    const enabled = wrapper.classList.toggle(action === 'wrap' ? 'nowrap' : 'numbered')
    button.setAttribute('aria-pressed',String(action === 'wrap' ? !enabled : enabled))
  }
}
