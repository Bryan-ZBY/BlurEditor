import { installTips } from '../toolbarTip.js'
import { plainText } from '../services/plainText.js'
import { parseDocument } from '../services/structure.js'
import { documentHtml } from '../services/renderer.js'
import { diagramSvg } from '../services/diagrams.js'
import { imageBlob } from '../services/disk.js'
import { imageFile } from '../services/documentCodec.js'
import { createCodeReader } from './codeReader.js'
import syntaxCss from '../syntax.css?inline'
import proseCss from '../prose.css?inline'
import { resolveTheme } from '../composables/useTheme.js'
import { fonts } from '../composables/useReadingLayout.js'

const DEFAULT_EXPORT_OPTIONS = {
  themeMode: 'current',
  title: 'document.md',
  previewFont: 'system',
  previewFontSize: '16',
  previewLineHeight: '1.75',
  tableOfContentsTitle: '目录',
  includeTableOfContents: true,
  previewPageWidth: 80
}

function createThemeProbe(themeName) {
  const probe = document.createElement('div')
  probe.setAttribute('data-theme', themeName)
  probe.style.position = 'absolute'
  probe.style.inset = '-9999px 0 0 -9999px'
  probe.style.opacity = '0'
  probe.style.pointerEvents = 'none'
  return probe
}

function readThemeToken(styles, key, fallback) {
  return styles.getPropertyValue(key).trim() || fallback
}

function escapeHtml(text) {
  const div = document.createElement('div')
  div.textContent = String(text ?? '')
  return div.innerHTML
}

function resolveThemeTokens(themeMode = 'current') {
  const preset = resolveTheme(themeMode)
  let probe = null
  let styles = getComputedStyle(document.documentElement)

  if (preset) {
    probe = createThemeProbe(preset.id)
    document.body.appendChild(probe)
    styles = getComputedStyle(probe)
  }

  try {
    return {
      syntax: ['bg', 'header', 'border', 'divider', 'fg', 'muted', 'string', 'keyword', 'number', 'name', 'attr']
        .map(key => `--code-${key}:${styles.getPropertyValue('--code-' + key).trim()};`)
        .join(''),
      heading: readThemeToken(styles, '--heading', '#202124'),
      accentLine: readThemeToken(styles, '--accent-line', '#929396'),
      match: readThemeToken(styles, '--match', '#f6e6b9'),
      editorBg: readThemeToken(styles, '--editor-bg', '#ffffff'),
      previewBg: readThemeToken(styles, '--preview-bg', '#ffffff'),
      textPrimary: readThemeToken(styles, '--text-primary', '#111827'),
      textSecondary: readThemeToken(styles, '--text-secondary', '#334155'),
      accentIndigo: readThemeToken(styles, '--accent-indigo', '#6366f1'),
      accentPurple: readThemeToken(styles, '--accent-purple', '#8b5cf6'),
      borderColor: readThemeToken(styles, '--border-color', '#e2e8f0'),
      borderStrong: readThemeToken(styles, '--border-color-strong', '#cbd5e1'),
      hoverBg: readThemeToken(styles, '--hover-bg', 'rgba(0,0,0,0.03)'),
      editorText: readThemeToken(styles, '--editor-text', '#1f2937'),
      menuBg: readThemeToken(styles, '--menu-bg', '#ffffff'),
      menuBorder: readThemeToken(styles, '--menu-border', '#e5e7eb')
    }
  } finally {
    if (probe && probe.parentNode) {
      probe.parentNode.removeChild(probe)
    }
  }
}

function clampPageWidth(value) {
  const number = Number(value)
  const safe = Number.isFinite(number) ? number : 100
  return Math.max(40, Math.min(100, safe))
}

function buildTableOfContents(headings, title = '目录') {
  if (!headings.length) return ''

  const items = headings
    .map(
      heading =>
        `<li class="toc-item toc-level-${heading.level}"><a href="#${escapeHtml(heading.id)}">${escapeHtml(heading.text)}</a></li>`
    )
    .join('\n')

  return `
    <nav class="markdown-toc">
      <h2>${escapeHtml(title)}</h2>
      <ul class="toc-list">
        ${items}
      </ul>
    </nav>
  `
}

function buildExportStyles(theme, options) {
  const font = fonts[options.previewFont] || fonts.system
  const fontSize = `${options.previewFontSize || 16}px`
  const columns = Number(options.previewColumns)
  const smart = columns >= 32 && columns <= 60
  const width = smart ? `calc(${columns + 12}em + 2.5rem)` : `${clampPageWidth(options.previewPageWidth)}%`

  return `
    :root { ${theme.syntax} }
    ${syntaxCss}
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 0;
      font-family: ${font};
      color: ${theme.textPrimary};
      background: ${theme.previewBg};
      line-height: 1.7;
      -webkit-font-smoothing: antialiased;
      -moz-osx-font-smoothing: grayscale;
    }
    .container {
      width: 100%;
      font-size: ${fontSize};
      max-width: ${width};
      margin: 0 auto;
      padding: 2rem 1.25rem;
      background: ${theme.editorBg};
      min-height: 100vh;
    }
    ${smart ? `.container .markdown-preview > :is(h1,h2,h3,h4,h5,h6,p,blockquote,ul,ol,hr,nav,table:not(:has(th:nth-child(4)))) {
      max-width:${columns * Number(options.previewFontSize || 16)}px; margin-inline:auto;
    }` : ''}
    .markdown-preview {
      color: ${theme.textPrimary};
      line-height: ${options.previewLineHeight};
      font-size: ${fontSize};
      font-family: ${font};
      overflow-wrap: break-word;
      word-wrap: break-word;
      word-break: break-word;
    }
    .markdown-preview h1,
    .markdown-preview h2,
    .markdown-preview h3,
    .markdown-preview h4,
    .markdown-preview h5,
    .markdown-preview h6 {
      color: ${theme.heading};
      margin: 1.6em 0 0.65em;
      line-height: 1.4;
      font-weight: 600;
      letter-spacing: -0.01em;
    }
    .markdown-preview h1 { font-size: 1.94em; font-weight: 650; margin-block: 1.25em .5em; }
    .markdown-preview h2 { font-size: 1.45em; margin-block: 1.42em .5em; }
    .markdown-preview h3 { font-size: 1.2em; margin-block: 1.3em .42em; }
    .markdown-preview p,
    .markdown-preview ul,
    .markdown-preview ol {
      margin-top: 0;
      margin-bottom: 1rem;
    }
    .markdown-preview a {
      color: ${theme.accentIndigo};
      text-decoration: underline;
      text-decoration-color: ${theme.accentLine};
      text-underline-offset: .2em;
      text-decoration-thickness: 1px;
    }
    .markdown-preview a:hover { color: ${theme.accentPurple}; text-decoration-color: currentColor; }
    .markdown-preview code {
      font-family: var(--code-font);
      font-size: 85%;
      padding: 0.18em 0.45em;
      border-radius: 5px;
      background: ${theme.hoverBg};
      color: ${theme.textPrimary};
      white-space: pre-wrap;
      word-break: break-word;
    }
    .markdown-preview :is(ul,ol) { padding-left: 1.7em; }
    .markdown-preview img {
      max-width: 100%;
      height: auto;
      border-radius: 8px;
      margin: 0.5rem 0;
      border: 1px solid ${theme.borderColor};
    }
    .markdown-preview blockquote {
      margin: 1.35em 0;
      padding: .1em 0 .1em 1em;
      color: ${theme.textSecondary};
      border-left: 3px solid ${theme.borderStrong};
    }
    .markdown-preview blockquote > :last-child { margin-bottom: 0; }
    ${proseCss}
    .markdown-preview hr {
      border: none;
      height: 1px;
      margin: 2em 0;
      background: ${theme.borderStrong};
    }
    .markdown-preview table {
      width: 100%;
      border-collapse: collapse;
      margin: 1.2rem 0;
      border: 1px solid ${theme.borderColor};
      border-radius: 10px;
      overflow: hidden;
    }
    .markdown-preview th,
    .markdown-preview td {
      border-bottom: 1px solid ${theme.borderColor};
      padding: 0.7rem 0.85rem;
      text-align: left;
    }
    .markdown-preview th { background: ${theme.hoverBg}; }
    .markdown-preview tr:hover { background: ${theme.hoverBg}; }
    .markdown-toc {
      margin-bottom: 2rem;
      padding: 1rem;
      border: 1px dashed ${theme.borderColor};
      border-radius: 10px;
      background: ${theme.menuBg};
      color: ${theme.textPrimary};
    }
    .markdown-toc h2 {
      margin-top: 0;
      margin-bottom: 0.8rem;
      font-size: 0.95rem;
      text-transform: uppercase;
      color: ${theme.textSecondary};
      letter-spacing: 0.02em;
      font-weight: 700;
    }
    .markdown-toc .toc-list {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    .markdown-toc .toc-item {
      margin: 0.34rem 0;
      line-height: 1.4;
    }
    .markdown-toc .toc-level-2 { margin-left: 0.85rem; }
    .markdown-toc .toc-level-3 { margin-left: 1.7rem; }
    .markdown-toc .toc-level-4 { margin-left: 2.55rem; }
    .markdown-toc .toc-level-5 { margin-left: 3.4rem; }
    .markdown-toc .toc-level-6 { margin-left: 4.25rem; }
    .markdown-toc a {
      color: ${theme.textSecondary};
      text-decoration: none;
    }
    .markdown-toc a:hover {
      color: ${theme.accentIndigo};
      text-decoration: underline;
    }
    .markdown-preview mark {
      background: ${theme.match};
      color: inherit;
      padding: 0.05rem 0.12rem;
      border-radius: 2px;
    }
    .markdown-preview .mermaid-source { position: relative; }
    .markdown-preview .mermaid-chart { background: ${theme.editorBg}; }
    .markdown-preview .mermaid-chart svg {
      width: 100%;
      height: auto;
    }
  `
}

// Embedded in exported documents without any app runtime or network requests.
function offlineReader(reader) {
  const rail = document.querySelector('body > progress')
  const viewer = document.querySelector('body > dialog')
  const host = viewer.querySelector('div')
  let scale = 1,
    x = 0,
    y = 0,
    drag
  function paint() {
    host.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + scale + ')'
  }
  function update() {
    rail.value = scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight)
  }
  addEventListener('scroll', update)
  addEventListener('resize', update)
  document.querySelector('main').addEventListener('keydown', reader.keydown)
  update()
  document.addEventListener('click', e => {
    if (viewer.open) {
      if (e.target.closest('button') || e.target === viewer) viewer.close()
      return
    }
    if (reader.click(e)) {
      update()
      return
    }
    const media = e.target.closest('.mermaid-chart svg,main img[src]')
    if (!media || e.target.closest('a')) return
    const clone = media.cloneNode(true)
    if (media.tagName.toLowerCase() === 'svg') {
      const blob = new Blob([new XMLSerializer().serializeToString(clone)], { type: 'image/svg+xml' })
      const object = URL.createObjectURL(blob)
      const img = new Image()
      img.src = object
      viewer.onclose = () => {
        URL.revokeObjectURL(object)
        viewer.onclose = null
      }
      host.replaceChildren(img)
    } else host.replaceChildren(clone)
    scale = 1
    x = 0
    y = 0
    paint()
    viewer.showModal()
  })
  viewer.onwheel = e => {
    e.preventDefault()
    scale = Math.max(0.1, Math.min(12, scale * (e.deltaY > 0 ? 0.8 : 1.25)))
    paint()
  }
  host.onpointerdown = e => {
    e.preventDefault()
    host.setPointerCapture(e.pointerId)
    drag = [e.clientX - x, e.clientY - y]
  }
  host.onpointermove = e => {
    if (drag) {
      x = e.clientX - drag[0]
      y = e.clientY - drag[1]
      paint()
    }
  }
  host.onpointerup = host.onpointercancel = () => {
    drag = null
  }
  host.ondblclick = () => {
    scale = 1
    x = 0
    y = 0
    paint()
  }
}

function dataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

async function buildExportHtml(content, fileName, inputOptions = {}) {
  const options = { ...DEFAULT_EXPORT_OPTIONS, ...inputOptions }
  const theme = resolveThemeTokens(options.themeMode)
  const model = parseDocument(content)
  const root = documentHtml(model)
  const missing = []
  for (const img of root.querySelectorAll('img')) {
    if (img.src?.startsWith('data:image/')) continue
    const src = img.dataset.local
    try {
      let entry = options.entry
      if (options.ranges) {
        let block = img
        while (block.parentElement !== root) block = block.parentElement
        entry = options.ranges.findLast(r => r.offset <= Number(block.dataset.offset))?.entry
      }
      if (!entry || !src || !imageFile.test(src.split(/[?#]/)[0])) throw new Error()
      img.src = await dataUrl(await imageBlob(entry, src))
      img.removeAttribute('data-local')
    } catch {
      missing.push(src || img.alt || '外部图片')
      img.replaceWith(document.createTextNode('〔图片未嵌入 · ' + (img.alt || src || '无权限') + '〕'))
    }
  }
  let index = 0
  for (const block of root.querySelectorAll('.mermaid-source')) {
    const code = block.querySelector('pre code')
    if (!code) continue
    index++
    try {
      const svg = await diagramSvg(code.textContent, options.chartTheme || options.themeMode)
      block.className = 'mermaid-chart'
      block.innerHTML = svg
      block.removeAttribute('data-raw')
    } catch {
      missing.push('Mermaid 图表 ' + index + '（保留源码）')
    }
  }
  for (const link of root.querySelectorAll('a[data-wiki]')) {
    try {
      const path = decodeURIComponent(link.dataset.wiki)
      link.setAttribute('href', path.startsWith('#') ? path : '#')
      link.dataset.tip = path
    } catch {
      link.removeAttribute('href')
    }
  }
  if (missing.length)
    options.onNotify?.('有 ' + missing.length + ' 个资源未嵌入：' + missing.slice(0, 4).join('、'), 'warning')
  const toc = options.includeTableOfContents
    ? buildTableOfContents(model.headings, options.tableOfContentsTitle)
    : ''
  const nonce = crypto.randomUUID().replaceAll('-', '')
  return `<!DOCTYPE html>
<html lang="zh-CN" data-theme="${resolveTheme(options.themeMode)?.id || 'ink'}" data-code-style="${['contrast','follow'].includes(options.codeStyle) ? options.codeStyle : 'dark'}"><head>
  <meta charset="utf-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; script-src 'nonce-${nonce}'; base-uri 'none'; form-action 'none'">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(options.title || fileName)}</title>
  <style>${buildExportStyles(theme, options)}
    .markdown-preview pre code { white-space:normal; background:transparent; color:inherit; padding:0; font:inherit }
    #toolbar-tip{position:fixed;z-index:9999;pointer-events:none;user-select:none;padding:6px 10px;border-radius:7px;background:#252831;color:#fff;font:13px/1.5 system-ui;overflow-wrap:anywhere;width:max-content;max-width:min(360px,100vw - 14px)}
    main img,.mermaid-chart svg{cursor:zoom-in}
    .media-viewer { width:100vw; height:100vh; max-width:none; max-height:none; border:0; padding:0; background:#080b10ed;overflow:hidden }
    .media-viewer[open]{display:grid;place-items:center}.media-viewer div{cursor:grab;touch-action:none}.media-viewer img{display:block;max-width:95vw;max-height:93vh}
    .media-viewer button{position:fixed;right:24px;top:18px;background:#222;color:white;border:0;padding:10px;border-radius:8px;cursor:pointer}
    progress{position:fixed;top:0;left:0;width:100%;height:3px;border:0;z-index:10;accent-color:${theme.accentIndigo}}
    @media print{progress,dialog{display:none}.folded pre{display:block!important}}
  </style>
</head>
<body>
  <progress max="1" value="0"></progress>
  <dialog class="media-viewer"><div></div><button>关闭 Esc</button></dialog>
  <div class="container"><main class="markdown-preview">${toc}${root.innerHTML}</main></div>
  <script nonce="${nonce}">(${installTips.toString()})();(${offlineReader.toString()})((${createCodeReader.toString()})())</script>
</body></html>`
}

export function exportAsMarkdown(content, fileName) {
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' })
  downloadBlob(blob, ensureMdExtension(fileName))
}

export async function exportAsHTML(content, fileName, options = {}) {
  const mergedOptions = { ...DEFAULT_EXPORT_OPTIONS, ...options, title: options.title || fileName }
  const html = await buildExportHtml(content, fileName, mergedOptions)
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
  downloadBlob(blob, replaceExtension(fileName, '.html'))
}

export function exportAsPlainText(content, fileName) {
  const text = plainText(content)
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' })
  downloadBlob(blob, replaceExtension(fileName, '.txt'))
}

export function copyAsRichText(content) {
  const htmlContent = documentHtml(parseDocument(content)).innerHTML
  const textContent = content

  if (navigator.clipboard && window.ClipboardItem) {
    const htmlBlob = new Blob([htmlContent], { type: 'text/html' })
    const textBlob = new Blob([textContent], { type: 'text/plain' })
    const clipboardItem = new ClipboardItem({
      'text/html': htmlBlob,
      'text/plain': textBlob
    })
    return navigator.clipboard.write([clipboardItem])
  }
  return navigator.clipboard.writeText(textContent)
}

function downloadBlob(blob, fileName) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}

function ensureMdExtension(fileName) {
  if (!fileName) return 'document.md'
  if (fileName.endsWith('.md')) return fileName
  return fileName + '.md'
}

function replaceExtension(fileName, newExt) {
  if (!fileName) return 'document' + newExt
  const base = fileName.replace(/\.[^.]+$/, '')
  return base + newExt
}
